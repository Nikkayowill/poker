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
import { WORD_STACK_ANSWERS } from "@/lib/arcade/puzzles/word-stack-answers";
import { wordStackHardAnswers } from "@/lib/arcade/puzzles/word-stack-hard-answers";
import { isAllowedWordStackGuess } from "@/lib/arcade/puzzles/word-stack-dictionary";
import {
  startWordStackRound,
  submitWordStackGuess,
  toWordStackSnapshot,
  wordStackGuessProblem,
  type WordStackRound,
  type WordStackSnapshot,
  type WordStackWordTier,
} from "@/lib/arcade/puzzles/word-stack";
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
  anteUpWordStackPayout,
  wordStackDailyBonusMultiplier,
  wordStackStakeRules,
} from "@/lib/arcade/ante-up-word-stack";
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
 * The answer never leaves this file: every response goes through toWordStackSnapshot, which nulls it until the
 * round is over.
 */

export const WORD_STACK_GAME = "word-stack";

export interface StoredWordStackRound extends WordStackRound {
  wager: number;
  wagerLadder?: WagerLadder;
}

interface WordStackView {
  /** Null when the player has not opened today's board yet. */
  round: (WordStackSnapshot & { wager: number; payout: number }) | null;
  profile: PlayerProfile;
  day: string;
  puzzleNumber: number;
  msUntilNextPuzzle: number;
}

export class WordStackRequestError extends ArcadeRequestError<
  WordStackSnapshot,
  "unknown-word" | "rolled-over" | "stale"
> {
  readonly name = "WordStackRequestError";
}

type StoredWordStack = StoredPuzzleRound<StoredWordStackRound>;

/** A word drawn for one wagered board only. */
function privateAnswer(tier: WordStackWordTier | null, dailyAnswer: string): string {
  const pool = (tier ? wordStackHardAnswers(tier) : WORD_STACK_ANSWERS).filter((word) => word !== dailyAnswer);
  return pool[randomInt(pool.length)];
}

function today(now = new Date()) {
  const day = puzzleDay(now);
  return { day, number: puzzleNumber(day), msUntilNext: msUntilNextPuzzle(now) };
}

function snapshot(stored: StoredWordStack): WordStackSnapshot {
  return toWordStackSnapshot(stored.round, {
    day: stored.day,
    puzzleNumber: puzzleNumber(stored.day),
    version: stored.version,
  });
}

function view(
  stored: StoredWordStack | null,
  profile: PlayerProfile,
  clock: ReturnType<typeof today>,
  viewDay: string = clock.day,
): WordStackView {
  return {
    round: stored
      ? {
          ...snapshot(stored),
          wager: stored.round.wager,
          payout: anteUpWordStackPayout({
            wager: stored.round.wager,
            word: stored.round,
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

export async function readWordStackPuzzle(token: string, day?: string): Promise<WordStackView> {
  const profile = await ensureProfile(token);
  const clock = today();
  const targetDay = day ?? clock.day;
  const stored = await getPuzzleRound<StoredWordStackRound>(profile.id, WORD_STACK_GAME, targetDay);
  return view(stored, profile, clock, targetDay);
}

export async function startWordStackPuzzle(
  token: string,
  wagerInput = 0,
  day?: string,
): Promise<WordStackView & { resumed: boolean }> {
  const profile = await ensureProfile(token);
  const clock = today();
  const targetDay = day ?? clock.day;
  const isArchive = targetDay !== clock.day;

  if (targetDay > clock.day) throw new WordStackRequestError("That puzzle hasn't been posted yet.", 400);
  if (targetDay < PUZZLE_EPOCH_DAY) {
    throw new WordStackRequestError("There's no puzzle before the archive begins.", 400);
  }

  const existing = await getPuzzleRound<StoredWordStackRound>(profile.id, WORD_STACK_GAME, targetDay);
  if (existing) return { ...view(existing, profile, clock, targetDay), resumed: true };

  if (!Number.isInteger(wagerInput) || wagerInput < 0) {
    throw new WordStackRequestError("That is not a wager.", 400);
  }
  if (isArchive && wagerInput > 0) {
    throw new WordStackRequestError("Archive puzzles are free to play — wagering is only on today's word.", 400);
  }
  if (wagerInput > 0 && wagerInput < MIN_ANTE_UP_WAGER) {
    throw new WordStackRequestError(
      `Wager at least ${MIN_ANTE_UP_WAGER.toLocaleString()} Gold, or play free.`,
      400,
    );
  }
  const stakeProblem = anteUpStakeProblem(WORD_STACK_GAME, null, wagerInput);
  if (stakeProblem) throw new WordStackRequestError(stakeProblem, 400);

  // The canonical answer for the day, cached on first ask: recomputing pickDaily for an old day is wrong once the
  // pool has grown. Resolved before the debit.
  const dailyAnswer = await getOrCreateCanonicalAnswer(
    WORD_STACK_GAME,
    targetDay,
    () => pickDaily(WORD_STACK_ANSWERS, targetDay, WORD_STACK_GAME),
    (round) => (round as StoredWordStackRound).answer,
  );

  // Gold is never staked on the shared daily word: a second account could play it free first and pass it on.
  const stakeRules = wordStackStakeRules(wagerInput);
  const tier = stakeRules.wordTier;
  const answer = wagerInput > 0 ? privateAnswer(tier, dailyAnswer) : dailyAnswer;

  // Rule 1: the wager leaves first. Null is "cannot afford", not an error;
  // the ledgered spend is the authority.
  const wagerCorrelationId = `word_stack_wager:${randomUUID()}`;
  const debited =
    wagerInput > 0 ? await spendStakeLedgered(profile, wagerInput, wagerCorrelationId, "word_stack_wager") : profile;
  if (!debited) {
    throw new WordStackRequestError(`You need ${wagerInput.toLocaleString()} Gold to wager this.`, 400);
  }

  // The stake band's rules are copied onto the round so a live round never changes.
  const round: StoredWordStackRound = {
    ...startWordStackRound(answer),
    ...(tier ? { wordTier: tier } : {}),
    wager: wagerInput,
    ...(wagerInput > 0 ? { wagerLadder: stakeRules.ladder } : {}),
  };

  let stored: StoredWordStack;
  try {
    stored = await createPuzzleRound<StoredWordStackRound>({
      profileId: profile.id,
      game: WORD_STACK_GAME,
      day: targetDay,
      round,
      complete: false,
    });
  } catch (error) {
    // The row never came into existence, so the player must not have paid for it.
    if (wagerInput > 0) {
      await creditGoldByProfileLedgered(profile.id, wagerInput, wagerCorrelationId, "word_stack_wager_refund").catch(
        (refundError) => {
          console.error("word_stack.open_refund_failed", {
            profileId: profile.id,
            wager: wagerInput,
            error: refundError,
          });
        },
      );
    }
    if (error instanceof DailyPuzzleAlreadyStarted) {
      // Lost a race with another tab. The board that won is the real one.
      const live = await getPuzzleRound<StoredWordStackRound>(profile.id, WORD_STACK_GAME, targetDay);
      if (live) return { ...view(live, profile, clock, targetDay), resumed: true };
    }
    throw error;
  }

  // The attempt exists now, so the reconcile sweep must leave this debit alone.
  if (wagerInput > 0) {
    await confirmGoldDebitLedgered(wagerCorrelationId).catch((confirmError) => {
      console.error("word_stack.open_confirm_failed", {
        profileId: profile.id,
        wagerCorrelationId,
        error: confirmError,
      });
    });
  }

  if (wagerInput > 0) await awardWager(profile.id, token, wagerInput, new Date());

  return { ...view(stored, profile, clock, targetDay), resumed: false };
}

/** Any day from PUZZLE_EPOCH_DAY to today; getPuzzleRound's profile scoping is what protects other players' boards. */
export async function playWordStackGuess(
  token: string,
  input: { day: string; version: number; guess: string },
): Promise<WordStackView> {
  const profile = await ensureProfile(token);
  const clock = today();

  if (input.day > clock.day) {
    throw new WordStackRequestError(
      "A new puzzle just went up — this board has rolled over.",
      409,
      { reason: "rolled-over" },
    );
  }
  if (input.day < PUZZLE_EPOCH_DAY) {
    throw new WordStackRequestError("There's no puzzle before the archive begins.", 400);
  }

  const current = await getPuzzleRound<StoredWordStackRound>(profile.id, WORD_STACK_GAME, input.day);
  if (!current) throw new WordStackRequestError("You have not started that puzzle.", 404);
  const isToday = current.day === clock.day;

  if (current.version !== input.version) {
    throw new WordStackRequestError("That board moved on. Here is where it actually stands.", 409, {
      reason: "stale",
      round: snapshot(current),
    });
  }

  const problem = wordStackGuessProblem(current.round, input.guess);
  if (problem === "finished") {
    throw new WordStackRequestError("That puzzle is already done.", 409, { round: snapshot(current) });
  }
  if (problem) {
    throw new WordStackRequestError("A guess is five letters.", 400, { round: snapshot(current) });
  }

  if (!isAllowedWordStackGuess(input.guess)) {
    throw new WordStackRequestError("Not in the word list.", 400, {
      reason: "unknown-word",
      round: snapshot(current),
    });
  }

  const nextWord = submitWordStackGuess(current.round, input.guess);
  const next: StoredWordStackRound = {
    ...nextWord,
    wager: current.round.wager,
    ...(current.round.wagerLadder ? { wagerLadder: current.round.wagerLadder } : {}),
  };
  const complete = next.status !== "active";
  const stored = await advancePuzzleRound<StoredWordStackRound>(current, next, complete);
  if (!stored) {
    // A lost race did not happen. Return the board that did.
    const live = await getPuzzleRound<StoredWordStackRound>(profile.id, WORD_STACK_GAME, current.day);
    throw new WordStackRequestError("That board moved on. Here is where it actually stands.", 409, {
      reason: "stale",
      round: live ? snapshot(live) : undefined,
    });
  }

  // Awaited: a serverless instance can freeze right after responding and drop an unawaited call.
  if (complete && isToday) await applyMissionEvent(profile.id, { kind: "puzzle_completed" });
  if (complete && isToday) await applyAchievementEvent(profile.id, { kind: "puzzle_completed" });

  if (complete && current.round.wager > 0) {
    const payout = anteUpWordStackPayout({
      wager: current.round.wager,
      word: next,
      ladder: current.round.wagerLadder,
    });
    if (payout > 0) {
      await creditGoldByProfileLedgered(
        profile.id,
        payout,
        `word_stack_payout:${profile.id}:${current.day}`,
        "word_stack_payout",
      ).catch((error) => {
        console.error("word-stack.wager_payout_credit_failed", { profileId: profile.id, payout, error });
      });
    }
    // The daily board settles once, so the profile and day are the idempotency
    // key. Recorded after the credit, win or lose, for the rank and the tracker.
    await recordSoloResult(profile.id, token, {
      game: "word-stack",
      correlationId: `word-stack:${profile.id}:${current.day}`,
      wager: current.round.wager,
      payout,
    });
  } else if (complete && isToday) {
    await creditDailyBonus(profile.id, wordStackDailyBonusMultiplier(next));
  }

  return view(stored, profile, clock, current.day);
}

type WordStackArchiveStatus = "not-started" | "active" | "won" | "lost";

interface WordStackArchiveDay {
  day: string;
  puzzleNumber: number;
  status: WordStackArchiveStatus;
}

/** Today is excluded. A null token reads as no progress and never mints a profile. */
export async function listWordStackArchive(token: string | null): Promise<WordStackArchiveDay[]> {
  const clock = today();
  const profile = token ? await ensureProfile(token) : null;
  const attempts = profile
    ? await getPuzzleRoundsForProfile<StoredWordStackRound>(profile.id, WORD_STACK_GAME, { before: clock.day })
    : [];
  const byDay = new Map(attempts.map((attempt) => [attempt.day, attempt]));

  const days: WordStackArchiveDay[] = [];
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

export function toWordStackErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That puzzle could not be played.");
}
