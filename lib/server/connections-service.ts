import "server-only";
import { randomInt, randomUUID } from "crypto";
import { NextResponse } from "next/server";
import {
  PUZZLE_EPOCH_DAY,
  msUntilNextPuzzle,
  pickDaily,
  previousDay,
  puzzleDay,
  puzzleNumber,
} from "@/lib/arcade/puzzles/daily";
import { CONNECTIONS_PUZZLES } from "@/lib/arcade/puzzles/connections-puzzles";
import {
  connectionsGuessProblem,
  startConnectionsRound,
  submitConnectionsGuess,
  toConnectionsSnapshot,
  type ConnectionsPuzzle,
  type ConnectionsRound,
  type ConnectionsSnapshot,
} from "@/lib/arcade/puzzles/connections";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  DailyPuzzleAlreadyStarted,
  advancePuzzleRound,
  createPuzzleRound,
  getOrCreateCanonicalAnswer,
  getPuzzleRound,
  getPuzzleRoundsForProfile,
  type StoredPuzzleRound,
} from "./daily-puzzle-store";
import {
  MIN_ANTE_UP_WAGER,
  anteUpConnectionsPayout,
  connectionsDailyBonusMultiplier,
  connectionsStakeRules,
} from "@/lib/arcade/ante-up-connections";
import type { WagerLadder } from "@/lib/arcade/ante-up-ladder";
import { anteUpStakeProblem } from "@/lib/arcade/ante-up-stakes";
import { ArcadeRequestError, toArcadeErrorResponse } from "./arcade-request";
import { applyAchievementEvent } from "./achievement-store";
import { creditDailyBonus } from "./daily-puzzle-bonus";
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
 * The groups never leave this file except through toConnectionsSnapshot. A wrong guess reports "one away" or
 * nothing: naming which word was wrong would give the solution away.
 */

export const CONNECTIONS_GAME = "connections";

export interface StoredConnectionsRound extends ConnectionsRound {
  wager: number;
  wagerLadder?: WagerLadder;
}

interface ConnectionsView {
  /** Null when the player has not opened today's board yet. */
  round: (ConnectionsSnapshot & { wager: number; payout: number }) | null;
  profile: PlayerProfile;
  day: string;
  puzzleNumber: number;
  msUntilNextPuzzle: number;
}

export class ConnectionsRequestError extends ArcadeRequestError<
  ConnectionsSnapshot,
  "repeat" | "rolled-over" | "stale"
> {
  readonly name = "ConnectionsRequestError";
}

type StoredConnections = StoredPuzzleRound<StoredConnectionsRound>;

const boardKey = (puzzle: ConnectionsPuzzle) => puzzle.groups.map((group) => group.label).join("|");

/** A board drawn for one wagered round only. */
function privateBoard(dailyBoard: ConnectionsPuzzle): ConnectionsPuzzle {
  const pool = CONNECTIONS_PUZZLES.filter((puzzle) => boardKey(puzzle) !== boardKey(dailyBoard));
  return pool[randomInt(pool.length)];
}

function today(now = new Date()) {
  const day = puzzleDay(now);
  return { day, number: puzzleNumber(day), msUntilNext: msUntilNextPuzzle(now) };
}

function snapshot(stored: StoredConnections): ConnectionsSnapshot {
  return toConnectionsSnapshot(stored.round, {
    day: stored.day,
    puzzleNumber: puzzleNumber(stored.day),
    version: stored.version,
  });
}

function view(
  stored: StoredConnections | null,
  profile: PlayerProfile,
  clock: ReturnType<typeof today>,
  viewDay: string = clock.day,
): ConnectionsView {
  return {
    round: stored
      ? {
          ...snapshot(stored),
          wager: stored.round.wager,
          payout: anteUpConnectionsPayout({
            wager: stored.round.wager,
            puzzle: stored.round,
            ladder: stored.round.wagerLadder,
          }),
        }
      : null,
    profile,
    day: viewDay,
    puzzleNumber: puzzleNumber(viewDay),
    msUntilNextPuzzle: clock.msUntilNext,
  };
}

export async function readConnectionsPuzzle(token: string, day?: string): Promise<ConnectionsView> {
  const profile = await ensureProfile(token);
  const clock = today();
  const targetDay = day ?? clock.day;
  const stored = await getPuzzleRound<StoredConnectionsRound>(profile.id, CONNECTIONS_GAME, targetDay);
  return view(stored, profile, clock, targetDay);
}

export async function startConnectionsPuzzle(
  token: string,
  wagerInput = 0,
  day?: string,
): Promise<ConnectionsView & { resumed: boolean }> {
  const profile = await ensureProfile(token);
  const clock = today();
  const targetDay = day ?? clock.day;
  const isArchive = targetDay !== clock.day;

  if (targetDay > clock.day) throw new ConnectionsRequestError("That puzzle hasn't been posted yet.", 400);
  if (targetDay < PUZZLE_EPOCH_DAY) {
    throw new ConnectionsRequestError("There's no puzzle before the archive begins.", 400);
  }

  const existing = await getPuzzleRound<StoredConnectionsRound>(profile.id, CONNECTIONS_GAME, targetDay);
  if (existing) return { ...view(existing, profile, clock, targetDay), resumed: true };

  if (!Number.isInteger(wagerInput) || wagerInput < 0) {
    throw new ConnectionsRequestError("That is not a wager.", 400);
  }
  if (isArchive && wagerInput > 0) {
    throw new ConnectionsRequestError("Archive puzzles are free to play — wagering is only on today's board.", 400);
  }
  if (wagerInput > 0 && wagerInput < MIN_ANTE_UP_WAGER) {
    throw new ConnectionsRequestError(
      `Wager at least ${MIN_ANTE_UP_WAGER.toLocaleString()} Gold, or play free.`,
      400,
    );
  }
  const stakeProblem = anteUpStakeProblem(CONNECTIONS_GAME, null, wagerInput);
  if (stakeProblem) throw new ConnectionsRequestError(stakeProblem, 400);

  // The canonical puzzle for the day, cached on first ask: recomputing pickDaily for an old day is wrong once the
  // pool has grown.
  const dailyBoard = await getOrCreateCanonicalAnswer(
    CONNECTIONS_GAME,
    targetDay,
    () => pickDaily(CONNECTIONS_PUZZLES, targetDay, CONNECTIONS_GAME),
    (round) => ({ groups: (round as StoredConnectionsRound).groups }),
  );
  // Gold is never staked on the shared daily board: a second account could play it free first and pass it on.
  const puzzle = wagerInput > 0 ? privateBoard(dailyBoard) : dailyBoard;

  // Rule 1: the wager leaves first. Null is "cannot afford", not an error;
  // the ledgered spend is the authority.
  const wagerCorrelationId = `connections_wager:${randomUUID()}`;
  const debited =
    wagerInput > 0 ? await spendStakeLedgered(profile, wagerInput, wagerCorrelationId, "connections_wager") : profile;
  if (!debited) {
    throw new ConnectionsRequestError(`You need ${wagerInput.toLocaleString()} Gold to wager this.`, 400);
  }

  // The stake band's rules are copied onto the round so a live round never changes.
  const stakeRules = connectionsStakeRules(wagerInput);
  const round: StoredConnectionsRound = {
    ...startConnectionsRound(puzzle, randomInt, { maxMistakes: stakeRules.maxMistakes }),
    wager: wagerInput,
    ...(wagerInput > 0 ? { wagerLadder: stakeRules.ladder } : {}),
  };

  let stored: StoredConnections;
  try {
    stored = await createPuzzleRound<StoredConnectionsRound>({
      profileId: profile.id,
      game: CONNECTIONS_GAME,
      day: targetDay,
      round,
      complete: false,
    });
  } catch (error) {
    if (wagerInput > 0) {
      await creditGoldByProfileLedgered(profile.id, wagerInput, wagerCorrelationId, "connections_wager_refund").catch(
        (refundError) => {
          console.error("connections.open_refund_failed", {
            profileId: profile.id,
            wager: wagerInput,
            error: refundError,
          });
        },
      );
    }
    if (error instanceof DailyPuzzleAlreadyStarted) {
      const live = await getPuzzleRound<StoredConnectionsRound>(profile.id, CONNECTIONS_GAME, targetDay);
      if (live) return { ...view(live, profile, clock, targetDay), resumed: true };
    }
    throw error;
  }

  // The attempt exists now, so the reconcile sweep must leave this debit alone.
  if (wagerInput > 0) {
    await confirmGoldDebitLedgered(wagerCorrelationId).catch((confirmError) => {
      console.error("connections.open_confirm_failed", {
        profileId: profile.id,
        wagerCorrelationId,
        error: confirmError,
      });
    });
  }

  if (wagerInput > 0) await awardWager(profile.id, token, wagerInput, new Date());

  return { ...view(stored, profile, clock, targetDay), resumed: false };
}

export async function playConnectionsGuess(
  token: string,
  input: { day: string; version: number; selection: string[] },
): Promise<ConnectionsView> {
  const profile = await ensureProfile(token);
  const clock = today();

  if (input.day > clock.day) {
    throw new ConnectionsRequestError(
      "A new puzzle just went up — this board has rolled over.",
      409,
      { reason: "rolled-over" },
    );
  }
  if (input.day < PUZZLE_EPOCH_DAY) {
    throw new ConnectionsRequestError("There's no puzzle before the archive begins.", 400);
  }

  const current = await getPuzzleRound<StoredConnectionsRound>(profile.id, CONNECTIONS_GAME, input.day);
  if (!current) throw new ConnectionsRequestError("You have not started that puzzle.", 404);
  const isToday = current.day === clock.day;

  if (current.version !== input.version) {
    throw new ConnectionsRequestError("That board moved on. Here is where it actually stands.", 409, {
      reason: "stale",
      round: snapshot(current),
    });
  }

  const problem = connectionsGuessProblem(current.round, input.selection);
  if (problem === "finished") {
    throw new ConnectionsRequestError("That puzzle is already done.", 409, {
      round: snapshot(current),
    });
  }
  if (problem === "repeat") {
    throw new ConnectionsRequestError("You have already tried that group.", 400, {
      reason: "repeat",
      round: snapshot(current),
    });
  }
  if (problem) {
    throw new ConnectionsRequestError("Pick four words that are still on the board.", 400, {
      round: snapshot(current),
    });
  }

  const nextPuzzle = submitConnectionsGuess(current.round, input.selection);
  const next: StoredConnectionsRound = {
    ...nextPuzzle,
    wager: current.round.wager,
    ...(current.round.wagerLadder ? { wagerLadder: current.round.wagerLadder } : {}),
  };
  const complete = next.status !== "active";
  const stored = await advancePuzzleRound<StoredConnectionsRound>(current, next, complete);
  if (!stored) {
    const live = await getPuzzleRound<StoredConnectionsRound>(profile.id, CONNECTIONS_GAME, current.day);
    throw new ConnectionsRequestError("That board moved on. Here is where it actually stands.", 409, {
      reason: "stale",
      round: live ? snapshot(live) : undefined,
    });
  }

  // Awaited: a serverless instance can freeze right after responding and drop an unawaited call.
  if (complete && isToday) await applyMissionEvent(profile.id, { kind: "puzzle_completed" });
  if (complete && isToday) await applyAchievementEvent(profile.id, { kind: "puzzle_completed" });

  if (complete && current.round.wager > 0) {
    const payout = anteUpConnectionsPayout({
      wager: current.round.wager,
      puzzle: next,
      ladder: current.round.wagerLadder,
    });
    if (payout > 0) {
      await creditGoldByProfileLedgered(
        profile.id,
        payout,
        `connections_payout:${profile.id}:${current.day}`,
        "connections_payout",
      ).catch((error) => {
        console.error("connections.wager_payout_credit_failed", { profileId: profile.id, payout, error });
      });
    }
    // The daily board settles once, so the profile and day are the idempotency
    // key. Recorded after the credit, win or lose, for the rank and the tracker.
    await recordSoloResult(profile.id, token, {
      game: "connections",
      correlationId: `connections:${profile.id}:${current.day}`,
      wager: current.round.wager,
      payout,
    });
  } else if (complete && isToday) {
    await creditDailyBonus(profile.id, connectionsDailyBonusMultiplier(next));
  }

  return view(stored, profile, clock, current.day);
}

type ConnectionsArchiveStatus = "not-started" | "active" | "won" | "lost";

interface ConnectionsArchiveDay {
  day: string;
  puzzleNumber: number;
  status: ConnectionsArchiveStatus;
}

/** Today is excluded. A null token reads as no progress and never mints a profile. */
export async function listConnectionsArchive(token: string | null): Promise<ConnectionsArchiveDay[]> {
  const clock = today();
  const profile = token ? await ensureProfile(token) : null;
  const attempts = profile
    ? await getPuzzleRoundsForProfile<StoredConnectionsRound>(profile.id, CONNECTIONS_GAME, { before: clock.day })
    : [];
  const byDay = new Map(attempts.map((attempt) => [attempt.day, attempt]));

  const days: ConnectionsArchiveDay[] = [];
  for (let day = previousDay(clock.day); day >= PUZZLE_EPOCH_DAY; day = previousDay(day)) {
    const attempt = byDay.get(day);
    days.push({
      day,
      puzzleNumber: puzzleNumber(day),
      status:
        !attempt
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

export function toConnectionsErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That puzzle could not be played.");
}
