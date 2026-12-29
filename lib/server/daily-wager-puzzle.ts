import "server-only";
import { randomUUID } from "crypto";
import {
  PUZZLE_EPOCH_DAY,
  msUntilNextPuzzle,
  previousDay,
  puzzleDay,
  puzzleNumber,
} from "@/lib/arcade/puzzles/daily";
import type { WagerLadder } from "@/lib/arcade/ante-up-ladder";
import { anteUpStakeProblem, type AnteUpGame } from "@/lib/arcade/ante-up-stakes";
import type { PlayerProfile } from "@/lib/profile/types";
import { applyAchievementEvent } from "./achievement-store";
import { creditDailyBonus } from "./daily-puzzle-bonus";
import {
  DailyPuzzleAlreadyStarted,
  advancePuzzleRound,
  createPuzzleRound,
  getOrCreateCanonicalAnswer,
  getPuzzleRound,
  getPuzzleRoundsForProfile,
  type StoredPuzzleRound,
} from "./daily-puzzle-store";
import { applyMissionEvent } from "./mission-store";
import {
  confirmGoldDebitLedgered,
  creditGoldByProfileLedgered,
  ensureProfile,
  spendStakeLedgered,
} from "./profile-store";
import { awardWager } from "./progression-store";
import { recordSoloResult } from "./solo-earnings-store";

/**
 * The life of a once-a-day puzzle that can be wagered on: Word Stack and Connections. A game supplies its rules;
 * everything that moves Gold is here.
 */

export interface DailyWagerRound {
  status: "active" | "won" | "lost";
  wager: number;
  wagerLadder?: WagerLadder;
}

interface GuessRefusal<TReason> {
  message: string;
  status: number;
  reason?: TReason;
}

interface DailyWagerRules<TRound extends DailyWagerRound, TSnapshot, TAnswer, TGuess, TReason extends string> {
  game: AnteUpGame & ("word-stack" | "connections");
  minWager: number;
  /** What an archive refusal calls today's puzzle. */
  noun: string;
  RequestError: new (
    message: string,
    status: number,
    options?: { reason?: TReason | "rolled-over" | "stale"; round?: TSnapshot },
  ) => Error;
  /** The puzzle everyone plays free on a day. `fromRound` recovers it from an attempt already stored. */
  daily: { compute(day: string): TAnswer; fromRound(round: TRound): TAnswer };
  /** A new board. A wagered one must not be the daily puzzle, which a second account could solve first. */
  deal(daily: TAnswer, wager: number): TRound;
  toSnapshot(round: TRound, meta: { day: string; puzzleNumber: number; version: number }): TSnapshot;
  refuseGuess(round: TRound, guess: TGuess): GuessRefusal<TReason> | null;
  submit(round: TRound, guess: TGuess): Omit<TRound, "wager" | "wagerLadder">;
  payout(round: TRound): number;
  dailyBonusMultiplier(round: TRound): number;
}

interface DailyWagerView<TSnapshot> {
  /** Null when the player has not opened that day's board yet. */
  round: (TSnapshot & { wager: number; payout: number }) | null;
  profile: PlayerProfile;
  day: string;
  puzzleNumber: number;
  msUntilNextPuzzle: number;
}

type ArchiveStatus = "not-started" | "active" | "won" | "lost";

function today(now = new Date()) {
  return { day: puzzleDay(now), msUntilNext: msUntilNextPuzzle(now) };
}

export function dailyWagerPuzzle<
  TRound extends DailyWagerRound,
  TSnapshot,
  TAnswer,
  TGuess,
  TReason extends string,
>(rules: DailyWagerRules<TRound, TSnapshot, TAnswer, TGuess, TReason>) {
  const { game, RequestError } = rules;
  /** Names this game's ledger reasons and log lines. Ledger reasons are stored, so it must not change. */
  const ledger = game.replace("-", "_");

  type Stored = StoredPuzzleRound<TRound>;

  const getRound = (profileId: string, day: string) => getPuzzleRound<TRound>(profileId, game, day);

  function snapshot(stored: Stored): TSnapshot {
    return rules.toSnapshot(stored.round, {
      day: stored.day,
      puzzleNumber: puzzleNumber(stored.day),
      version: stored.version,
    });
  }

  function view(
    stored: Stored | null,
    profile: PlayerProfile,
    clock: ReturnType<typeof today>,
    day: string,
  ): DailyWagerView<TSnapshot> {
    return {
      round: stored
        ? { ...snapshot(stored), wager: stored.round.wager, payout: rules.payout(stored.round) }
        : null,
      profile,
      day,
      puzzleNumber: puzzleNumber(day),
      msUntilNextPuzzle: clock.msUntilNext,
    };
  }

  async function read(token: string, day?: string): Promise<DailyWagerView<TSnapshot>> {
    const profile = await ensureProfile(token);
    const clock = today();
    const targetDay = day ?? clock.day;
    return view(await getRound(profile.id, targetDay), profile, clock, targetDay);
  }

  async function start(
    token: string,
    wager = 0,
    day?: string,
  ): Promise<DailyWagerView<TSnapshot> & { resumed: boolean }> {
    const profile = await ensureProfile(token);
    const clock = today();
    const targetDay = day ?? clock.day;

    if (targetDay > clock.day) throw new RequestError("That puzzle hasn't been posted yet.", 400);
    if (targetDay < PUZZLE_EPOCH_DAY) throw new RequestError("There's no puzzle before the archive begins.", 400);

    const existing = await getRound(profile.id, targetDay);
    if (existing) return { ...view(existing, profile, clock, targetDay), resumed: true };

    if (!Number.isInteger(wager) || wager < 0) throw new RequestError("That is not a wager.", 400);
    if (targetDay !== clock.day && wager > 0) {
      throw new RequestError(`Archive puzzles are free to play — wagering is only on today's ${rules.noun}.`, 400);
    }
    if (wager > 0 && wager < rules.minWager) {
      throw new RequestError(`Wager at least ${rules.minWager.toLocaleString()} Gold, or play free.`, 400);
    }
    const stakeProblem = anteUpStakeProblem(game, null, wager);
    if (stakeProblem) throw new RequestError(stakeProblem, 400);

    // The day's puzzle is cached on first ask: recomputing it later is wrong once the pool has grown. Resolved
    // before the debit, so a failure here costs nothing.
    const daily = await getOrCreateCanonicalAnswer(
      game,
      targetDay,
      () => rules.daily.compute(targetDay),
      (round) => rules.daily.fromRound(round as TRound),
    );
    const round = rules.deal(daily, wager);

    // The wager leaves first. Null is "cannot afford", not an error; the ledgered spend is the authority.
    const wagerCorrelationId = `${ledger}_wager:${randomUUID()}`;
    const debited =
      wager > 0 ? await spendStakeLedgered(profile, wager, wagerCorrelationId, `${ledger}_wager`) : profile;
    if (!debited) throw new RequestError(`You need ${wager.toLocaleString()} Gold to wager this.`, 400);

    let stored: Stored;
    try {
      stored = await createPuzzleRound<TRound>({
        profileId: profile.id,
        game,
        day: targetDay,
        round,
        complete: false,
      });
    } catch (error) {
      // The row never came into existence, so the player must not have paid for it.
      if (wager > 0) {
        await creditGoldByProfileLedgered(profile.id, wager, wagerCorrelationId, `${ledger}_wager_refund`).catch(
          (refundError) => {
            console.error(`${ledger}.open_refund_failed`, { profileId: profile.id, wager, error: refundError });
          },
        );
      }
      if (error instanceof DailyPuzzleAlreadyStarted) {
        // Lost a race with another tab. The board that won is the real one.
        const live = await getRound(profile.id, targetDay);
        if (live) return { ...view(live, profile, clock, targetDay), resumed: true };
      }
      throw error;
    }

    if (wager > 0) {
      // The attempt exists now, so the reconcile sweep must leave this debit alone.
      await confirmGoldDebitLedgered(wagerCorrelationId).catch((error) => {
        console.error(`${ledger}.open_confirm_failed`, { profileId: profile.id, wagerCorrelationId, error });
      });
      await awardWager(profile.id, token, wager, new Date());
    }

    return { ...view(stored, profile, clock, targetDay), resumed: false };
  }

  async function settle(token: string, profileId: string, stored: Stored, isToday: boolean): Promise<void> {
    // Awaited: a serverless instance can freeze right after responding and drop an unawaited call.
    if (isToday) {
      await applyMissionEvent(profileId, { kind: "puzzle_completed" });
      await applyAchievementEvent(profileId, { kind: "puzzle_completed" });
    }

    const { wager } = stored.round;
    if (wager <= 0) {
      if (isToday) await creditDailyBonus(profileId, game, stored.day, rules.dailyBonusMultiplier(stored.round));
      return;
    }

    const payout = rules.payout(stored.round);
    if (payout > 0) {
      await creditGoldByProfileLedgered(
        profileId,
        payout,
        `${ledger}_payout:${profileId}:${stored.day}`,
        `${ledger}_payout`,
      ).catch((error) => {
        console.error(`${ledger}.wager_payout_credit_failed`, { profileId, payout, error });
      });
    }
    // The daily board settles once, so the profile and day are the idempotency key. Recorded after the credit, win
    // or lose, for the rank and the tracker.
    await recordSoloResult(profileId, token, {
      game,
      correlationId: `${game}:${profileId}:${stored.day}`,
      wager,
      payout,
    });
  }

  /** Any day from PUZZLE_EPOCH_DAY to today; getPuzzleRound's profile scoping protects other players' boards. */
  async function play(
    token: string,
    input: { day: string; version: number },
    guess: TGuess,
  ): Promise<DailyWagerView<TSnapshot>> {
    const profile = await ensureProfile(token);
    const clock = today();

    if (input.day > clock.day) {
      throw new RequestError("A new puzzle just went up — this board has rolled over.", 409, {
        reason: "rolled-over",
      });
    }
    if (input.day < PUZZLE_EPOCH_DAY) throw new RequestError("There's no puzzle before the archive begins.", 400);

    const current = await getRound(profile.id, input.day);
    if (!current) throw new RequestError("You have not started that puzzle.", 404);

    const moved = "That board moved on. Here is where it actually stands.";
    if (current.version !== input.version) {
      throw new RequestError(moved, 409, { reason: "stale", round: snapshot(current) });
    }

    const refusal = rules.refuseGuess(current.round, guess);
    if (refusal) {
      throw new RequestError(refusal.message, refusal.status, {
        reason: refusal.reason,
        round: snapshot(current),
      });
    }

    const next = {
      ...rules.submit(current.round, guess),
      wager: current.round.wager,
      ...(current.round.wagerLadder ? { wagerLadder: current.round.wagerLadder } : {}),
    } as TRound;
    const complete = next.status !== "active";
    const stored = await advancePuzzleRound<TRound>(current, next, complete);
    if (!stored) {
      // A lost race did not happen. Return the board that did.
      const live = await getRound(profile.id, current.day);
      throw new RequestError(moved, 409, { reason: "stale", round: live ? snapshot(live) : undefined });
    }

    if (complete) await settle(token, profile.id, stored, current.day === clock.day);

    return view(stored, profile, clock, current.day);
  }

  /** Every past day, newest first. A null token reads as no progress and never mints a profile. */
  async function listArchive(token: string | null) {
    const clock = today();
    const profile = token ? await ensureProfile(token) : null;
    const attempts = profile
      ? await getPuzzleRoundsForProfile<TRound>(profile.id, game, { before: clock.day })
      : [];
    const byDay = new Map(attempts.map((attempt) => [attempt.day, attempt]));

    const days: { day: string; puzzleNumber: number; status: ArchiveStatus }[] = [];
    for (let day = previousDay(clock.day); day >= PUZZLE_EPOCH_DAY; day = previousDay(day)) {
      const attempt = byDay.get(day);
      days.push({
        day,
        puzzleNumber: puzzleNumber(day),
        status: !attempt
          ? "not-started"
          : attempt.status === "active"
            ? "active"
            : attempt.round.status === "won"
              ? "won"
              : "lost",
      });
    }
    return days;
  }

  return { read, start, play, listArchive };
}
