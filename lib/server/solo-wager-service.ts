import "server-only";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { MIN_ANTE_UP_WAGER, anteUpStakeProblem, type AnteUpGame } from "@/lib/arcade/ante-up-stakes";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  ActiveAnteUpAttemptExists,
  countWageredAttemptsSince,
  createAnteUpAttempt,
  getActiveAnteUpAttempt,
  getAnteUpAttemptById,
  type StoredAnteUpAttempt,
} from "./ante-up-store";
import { ArcadeRequestError, toArcadeErrorResponse } from "./arcade-request";
import { applyAchievementEvent } from "./achievement-store";
import { applyMissionEvent } from "./mission-store";
import {
  confirmGoldDebitLedgered,
  creditGoldByProfileLedgered,
  ensureProfile,
  spendStakeLedgered,
} from "./profile-store";
import { awardWager } from "./progression-store";
import { soloAdvance } from "./solo-settle";

/**
 * Everything between a solo wager and the wallet. Three ordering rules hold the money together:
 *   1. The wager is debited before the attempt exists, and refunded if the attempt cannot be saved.
 *   2. A payout is credited only when the version-guarded write came back non-null (the race winner).
 *   3. Settling is one credit of the payout, never a second debit.
 */

export class SoloWagerError<TSnapshot> extends ArcadeRequestError<TSnapshot, never> {
  readonly name = "SoloWagerError";
}

/** Wagered attempts per game in a rolling day, so a strong player can't farm the house. Free play is uncapped. */
export const SOLO_DAILY_WAGERED_LIMIT = 10;

interface SoloAttemptMeta {
  id: string;
  version: number;
}

interface SoloGame<TState, TSnapshot, TTier, TOptions> {
  game: AnteUpGame;
  /** Ledger reason, also the correlation id prefix. Stored in production: never rename one. */
  ledgerReason: string;
  payoutLog: string;
  openLog: string;
  /** How the daily-limit refusal names the game. */
  limitName: string;
  notStarted: string;
  movedOn: string;
  unplayable: string;
  parseTier(input: string | null): TTier;
  deal(tier: TTier, wager: number, now: Date, options: TOptions | undefined): TState;
  /** The state once its clock has run out, or null while nothing changed. Omit for games with no clock. */
  tick?(state: TState, now: Date): TState | null;
  resign(state: TState, now: Date): TState;
  /** Set where running out of time still pays for the score reached, so it is a result and not a refusal. */
  expiryPays?: boolean;
  /** What this state pays; zero for anything unfinished or lost. */
  payout(state: TState): number;
  snapshot(state: TState, meta: SoloAttemptMeta, now: Date): TSnapshot;
}

export function createSoloWagerService<
  TState extends { status: string; wager: number; multiplier?: number },
  TSnapshot,
  TTier extends string | null = null,
  TOptions = never,
>(config: SoloGame<TState, TSnapshot, TTier, TOptions>) {
  type Stored = StoredAnteUpAttempt<TState>;
  type Result = { attempt: TSnapshot; profile: PlayerProfile };
  type MaybeResult = { attempt: TSnapshot | null; profile: PlayerProfile };

  const { game, ledgerReason } = config;
  const advance = soloAdvance<TState>(config.payout);

  function snapshot(stored: Stored, now: Date): TSnapshot {
    return config.snapshot(stored.state, { id: stored.id, version: stored.version }, now);
  }

  /** Runs only for the write that won. A failed credit is logged, never thrown: the settled row stands either way. */
  async function payOut(profile: PlayerProfile, attemptId: string, state: TState): Promise<PlayerProfile | null> {
    const profileId = profile.id;
    const payout = config.payout(state);
    if (payout <= 0) return null;
    let credited: PlayerProfile | null = null;
    try {
      const result = await creditGoldByProfileLedgered(
        profileId,
        payout,
        `${ledgerReason}_payout:${attemptId}`,
        `${ledgerReason}_payout`,
      );
      if (result.success) credited = { ...profile, goldBalance: result.goldBalance };
    } catch (error) {
      console.error(`${config.payoutLog}.payout_credit_failed`, { profileId, payout, error });
    }
    await applyMissionEvent(profileId, { kind: "puzzle_completed" });
    await applyAchievementEvent(profileId, { kind: "puzzle_completed" });
    return credited;
  }

  /** Writes a finished state. Losing the race returns the winner's row and pays nothing. */
  async function finish(profile: PlayerProfile, current: Stored, next: TState): Promise<{ stored: Stored; paid: PlayerProfile | null }> {
    const advanced = await advance(current, next);
    if (!advanced) return { stored: (await getAnteUpAttemptById<TState>(current.id)) ?? current, paid: null };
    return { stored: advanced, paid: await payOut(profile, advanced.id, advanced.state) };
  }

  async function read(token: string, now = new Date()): Promise<MaybeResult> {
    const profile = await ensureProfile(token);
    const current = await getActiveAnteUpAttempt<TState>(profile.id, game);
    if (!current) return { attempt: null, profile };
    const expired = config.tick?.(current.state, now) ?? null;
    if (expired === null) return { attempt: snapshot(current, now), profile };
    const { stored, paid } = await finish(profile, current, expired);
    return { attempt: snapshot(stored, now), profile: paid ?? profile };
  }

  async function open(
    token: string,
    tierInput: string | null,
    wager: number,
    now = new Date(),
    options?: TOptions,
  ): Promise<Result> {
    const tier = config.parseTier(tierInput);
    const profile = await ensureProfile(token);

    if (!Number.isInteger(wager) || wager < 0) throw new SoloWagerError("That is not a wager.", 400);
    if (wager > 0 && wager < MIN_ANTE_UP_WAGER) {
      throw new SoloWagerError(`Wager at least ${MIN_ANTE_UP_WAGER.toLocaleString()} Gold, or play free.`, 400);
    }
    const stakeProblem = anteUpStakeProblem(game, tier, wager);
    if (stakeProblem) throw new SoloWagerError(stakeProblem, 400);

    if (wager > 0) {
      const sinceYesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      if ((await countWageredAttemptsSince(profile.id, game, sinceYesterday)) >= SOLO_DAILY_WAGERED_LIMIT) {
        throw new SoloWagerError(
          `You've wagered ${config.limitName} ${SOLO_DAILY_WAGERED_LIMIT} times in the last day. Try again later, or play free.`,
          429,
        );
      }
    }

    const correlationId = `${ledgerReason}:${randomUUID()}`;
    const debited = wager > 0 ? await spendStakeLedgered(profile, wager, correlationId, ledgerReason) : profile;
    if (!debited) throw new SoloWagerError(`You need ${wager.toLocaleString()} Gold to wager this.`, 400);

    let stored: Stored;
    try {
      const state = config.deal(tier, wager, now, options);
      stored = await createAnteUpAttempt<TState>({
        profileId: profile.id,
        game,
        tier,
        wager,
        multiplier: state.multiplier ?? 1,
        state,
      });
    } catch (error) {
      if (wager > 0) {
        await creditGoldByProfileLedgered(profile.id, wager, correlationId, `${ledgerReason}_refund`).catch(
          (refundError) => {
            console.error(`${config.openLog}.open_refund_failed`, {
              profileId: profile.id,
              wager,
              error: refundError,
            });
          },
        );
      }
      if (error instanceof ActiveAnteUpAttemptExists) throw new SoloWagerError(error.message, 409);
      throw error;
    }

    if (wager > 0) {
      await confirmGoldDebitLedgered(correlationId).catch((confirmError) => {
        console.error(`${config.openLog}.open_confirm_failed`, {
          profileId: profile.id,
          wagerCorrelationId: correlationId,
          error: confirmError,
        });
      });
      await awardWager(profile.id, token, wager, now);
    }

    return { attempt: snapshot(stored, now), profile: debited };
  }

  /**
   * One move on the caller's live attempt. `apply` returns the next state, or a sentence refusing the move.
   * Handing back the same state object means nothing changed, so nothing is written: a version bump there
   * would refuse the player's own next move.
   */
  async function move(
    token: string,
    version: number,
    now: Date,
    apply: (state: TState) => TState | string,
  ): Promise<Result> {
    const profile = await ensureProfile(token);
    const current = await getActiveAnteUpAttempt<TState>(profile.id, game);
    if (!current) throw new SoloWagerError(config.notStarted, 404);
    const conflict = (message: string, live: Stored) =>
      new SoloWagerError(message, 409, { round: snapshot(live, now) });

    const expired = config.tick?.(current.state, now) ?? null;
    if (expired !== null) {
      const { stored, paid } = await finish(profile, current, expired);
      if (!config.expiryPays) throw conflict("Time's up.", stored);
      if (stored.state.status === "active") throw conflict(config.movedOn, stored);
      return { attempt: snapshot(stored, now), profile: paid ?? profile };
    }
    if (current.version !== version) throw conflict(config.movedOn, current);

    const next = apply(current.state);
    if (typeof next === "string") throw conflict(next, current);
    if (next === current.state) return { attempt: snapshot(current, now), profile };

    const stored = await advance(current, next);
    if (!stored) {
      throw conflict(config.movedOn, (await getAnteUpAttemptById<TState>(current.id)) ?? current);
    }
    const paid = await payOut(profile, stored.id, stored.state);
    return { attempt: snapshot(stored, now), profile: paid ?? profile };
  }

  async function resign(token: string, now = new Date()): Promise<MaybeResult> {
    const profile = await ensureProfile(token);
    const current = await getActiveAnteUpAttempt<TState>(profile.id, game);
    if (!current) return { attempt: null, profile };
    const { stored, paid } = await finish(profile, current, config.resign(current.state, now));
    return { attempt: snapshot(stored, now), profile: paid ?? profile };
  }

  function toErrorResponse(error: unknown): NextResponse {
    return toArcadeErrorResponse(error, config.unplayable);
  }

  return { read, open, move, resign, toErrorResponse };
}
