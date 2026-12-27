import { describe, expect, it } from "vitest";
import {
  WORD_STACK_LADDER_BY_PRESSURE,
  anteUpWordStackPayout,
  wordStackDailyBonusMultiplier,
  wordStackStakeRules,
} from "./ante-up-word-stack";
import type { WordStackRound } from "./puzzles/word-stack";

function round(status: WordStackRound["status"], guessCount: number): Pick<WordStackRound, "status" | "guesses"> {
  return { status, guesses: Array(guessCount).fill("stone") };
}

describe("anteUpWordStackPayout", () => {
  it("pays nothing on anything but a win", () => {
    expect(anteUpWordStackPayout({ wager: 1000, word: round("active", 1) })).toBe(0);
    expect(anteUpWordStackPayout({ wager: 1000, word: round("lost", 6) })).toBe(0);
  });

  it.each([
    [1, 4],
    [2, 4],
    [3, 2.5],
    [4, 1.6],
    [5, 1.1],
    [6, 0.7],
  ])("pays wager * the tier for a %i-guess win", (guessCount, multiplier) => {
    expect(anteUpWordStackPayout({ wager: 1000, word: round("won", guessCount) })).toBe(Math.round(1000 * multiplier));
  });
});

describe("wordStackDailyBonusMultiplier", () => {
  it("floors a loss at 1.0x", () => {
    expect(wordStackDailyBonusMultiplier(round("lost", 6))).toBe(1.0);
  });

  it.each([
    [1, 3.0],
    [2, 3.0],
    [3, 2.2],
    [4, 1.6],
    [5, 1.2],
    [6, 1.0],
  ])("pays %ix for a win taking %i guesses", (guessCount, multiplier) => {
    expect(wordStackDailyBonusMultiplier(round("won", guessCount))).toBe(multiplier);
  });
});

describe("wordStackStakeRules", () => {
  it.each([
    [0, null, 0],
    [9_999, null, 0],
    [10_000, 1, 1],
    [100_000, 2, 2],
    [1_000_000, 3, 3],
  ] as const)("a %i wager: word tier %s, band %i ladder", (wager, wordTier, band) => {
    expect(wordStackStakeRules(wager)).toEqual({ wordTier, ladder: WORD_STACK_LADDER_BY_PRESSURE[band] });
  });

  it("profits only on a 3-guess solve or better from 10k up, with the top multiple shrinking by band", () => {
    const tops = ([1, 2, 3] as const).map((band) => {
      const ladder = WORD_STACK_LADDER_BY_PRESSURE[band];
      for (const guesses of [1, 2, 3]) expect(ladder[guesses]).toBeGreaterThan(1);
      for (const guesses of [4, 5, 6]) expect(ladder[guesses]).toBeLessThan(1);
      expect(ladder[6]).toBe(0);
      return ladder[1];
    });
    expect(tops).toEqual([...tops].sort((a, b) => b - a));
  });

  it("pays a 1M round from its stored ladder", () => {
    const ladder = WORD_STACK_LADDER_BY_PRESSURE[3];
    expect(anteUpWordStackPayout({ wager: 1_000_000, word: round("won", 3), ladder })).toBe(1_700_000);
    expect(anteUpWordStackPayout({ wager: 1_000_000, word: round("won", 4), ladder })).toBe(300_000);
    expect(anteUpWordStackPayout({ wager: 1_000_000, word: round("won", 6), ladder })).toBe(0);
  });

  it("floors an unnamed rung at the stored ladder's lowest value", () => {
    const ladder = WORD_STACK_LADDER_BY_PRESSURE[3];
    expect(anteUpWordStackPayout({ wager: 1000, word: round("won", 7), ladder })).toBe(0);
    expect(anteUpWordStackPayout({ wager: 1000, word: round("won", 7) })).toBe(700);
  });
});
