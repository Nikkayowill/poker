import "server-only";
import { randomInt } from "crypto";
import { NextResponse } from "next/server";
import { pickDaily } from "@/lib/arcade/puzzles/daily";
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
import {
  MIN_ANTE_UP_WAGER,
  anteUpWordStackPayout,
  wordStackDailyBonusMultiplier,
  wordStackStakeRules,
} from "@/lib/arcade/ante-up-word-stack";
import type { WagerLadder } from "@/lib/arcade/ante-up-ladder";
import { ArcadeRequestError, toArcadeErrorResponse } from "./arcade-request";
import { dailyWagerPuzzle } from "./daily-wager-puzzle";

/**
 * The answer never leaves the server: every response goes through toWordStackSnapshot, which nulls it until the
 * round is over.
 */

export const WORD_STACK_GAME = "word-stack";

export interface StoredWordStackRound extends WordStackRound {
  wager: number;
  wagerLadder?: WagerLadder;
}

type Reason = "unknown-word" | "rolled-over" | "stale";

export class WordStackRequestError extends ArcadeRequestError<WordStackSnapshot, Reason> {
  readonly name = "WordStackRequestError";
}

/** A word drawn for one wagered board only. */
function privateAnswer(tier: WordStackWordTier | null, dailyAnswer: string): string {
  const pool = (tier ? wordStackHardAnswers(tier) : WORD_STACK_ANSWERS).filter((word) => word !== dailyAnswer);
  return pool[randomInt(pool.length)];
}

const puzzle = dailyWagerPuzzle<StoredWordStackRound, WordStackSnapshot, string, string, Reason>({
  game: WORD_STACK_GAME,
  minWager: MIN_ANTE_UP_WAGER,
  noun: "word",
  RequestError: WordStackRequestError,
  daily: {
    compute: (day) => pickDaily(WORD_STACK_ANSWERS, day, WORD_STACK_GAME),
    fromRound: (round) => round.answer,
  },
  deal(dailyAnswer, wager) {
    // The stake band's rules are copied onto the round so a live round never changes.
    const { wordTier, ladder } = wordStackStakeRules(wager);
    return {
      ...startWordStackRound(wager > 0 ? privateAnswer(wordTier, dailyAnswer) : dailyAnswer),
      ...(wordTier ? { wordTier } : {}),
      wager,
      ...(wager > 0 ? { wagerLadder: ladder } : {}),
    };
  },
  toSnapshot: toWordStackSnapshot,
  refuseGuess(round, guess) {
    const problem = wordStackGuessProblem(round, guess);
    if (problem === "finished") return { message: "That puzzle is already done.", status: 409 };
    if (problem) return { message: "A guess is five letters.", status: 400 };
    if (!isAllowedWordStackGuess(guess)) {
      return { message: "Not in the word list.", status: 400, reason: "unknown-word" };
    }
    return null;
  },
  submit: submitWordStackGuess,
  payout: (round) => anteUpWordStackPayout({ wager: round.wager, word: round, ladder: round.wagerLadder }),
  dailyBonusMultiplier: wordStackDailyBonusMultiplier,
});

export const readWordStackPuzzle = puzzle.read;
export const startWordStackPuzzle = puzzle.start;
export const listWordStackArchive = puzzle.listArchive;

export function playWordStackGuess(token: string, input: { day: string; version: number; guess: string }) {
  return puzzle.play(token, input, input.guess);
}

export function toWordStackErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That puzzle could not be played.");
}
