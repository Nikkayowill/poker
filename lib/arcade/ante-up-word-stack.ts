import { ladderMultiplier, type WagerLadder } from "./ante-up-ladder";
import type { WordStackRound, WordStackWordTier } from "./puzzles/word-stack";
import { stakePressure, type StakePressure } from "./stake-pressure";

export { MIN_ANTE_UP_WAGER } from "./ante-up-stakes";

export const WAGER_MULTIPLIER_BY_GUESSES: WagerLadder = {
  1: 4, 2: 4, 3: 2.5, 4: 1.6, 5: 1.1, 6: 0.7,
};

export const WORD_STACK_LADDER_BY_PRESSURE: Readonly<Record<StakePressure, WagerLadder>> = {
  0: WAGER_MULTIPLIER_BY_GUESSES,
  1: { 1: 3, 2: 3, 3: 2.2, 4: 0.8, 5: 0.3, 6: 0 },
  2: { 1: 2.4, 2: 2.4, 3: 1.9, 4: 0.5, 5: 0, 6: 0 },
  3: { 1: 2, 2: 2, 3: 1.7, 4: 0.3, 5: 0, 6: 0 },
};

export interface WordStackStakeRules {
  wordTier: WordStackWordTier | null;
  ladder: WagerLadder;
}

export function wordStackStakeRules(wager: number): WordStackStakeRules {
  const pressure: StakePressure = stakePressure(wager);
  return {
    wordTier: pressure === 0 ? null : pressure,
    ladder: WORD_STACK_LADDER_BY_PRESSURE[pressure],
  };
}

export const WORD_STACK_TIER_LABELS: Readonly<Record<WordStackWordTier, string>> = {
  1: "Hard word",
  2: "Harder word",
  3: "Hardest word",
};

export const WORD_STACK_PRESSURE_RULES = {
  1: [
    "A harder word than the daily one, picked for look-alikes like _IGHT and _OUND. Guess any word you like.",
    "Profit needs 3 guesses or fewer: 1-2 pay 3x, 3 pays 2.2x, 4 pays back 0.8x, 5 pays 0.3x.",
  ],
  2: [
    "A much harder word, from the trickiest quarter of the list. Guess any word you like.",
    "Profit needs 3 guesses or fewer: 1-2 pay 2.4x, 3 pays 1.9x, 4 pays back 0.5x.",
  ],
  3: [
    "One of the hardest words in the list. Guess any word you like.",
    "Profit needs 3 guesses or fewer: 1-2 pay 2x, 3 pays 1.7x, 4 pays back 0.3x.",
  ],
} as const;

export const WORD_STACK_LADDER_FLOOR = 0.7;

const DAILY_BONUS_MULTIPLIER_BY_GUESSES: Readonly<Record<number, number>> = {
  1: 3.0, 2: 3.0, 3: 2.2, 4: 1.6, 5: 1.2, 6: 1.0,
};

export function anteUpWordStackPayout(input: {
  wager: number;
  word: Pick<WordStackRound, "status" | "guesses">;
  ladder?: WagerLadder;
}): number {
  if (input.word.status !== "won") return 0;
  const multiplier = ladderMultiplier(
    input.ladder,
    WAGER_MULTIPLIER_BY_GUESSES,
    input.word.guesses.length,
    Math.min(WORD_STACK_LADDER_FLOOR, ...Object.values(input.ladder ?? {})),
  );
  return Math.round(input.wager * multiplier);
}

export function wordStackDailyBonusMultiplier(round: Pick<WordStackRound, "status" | "guesses">): number {
  if (round.status === "lost") return 1.0;
  return DAILY_BONUS_MULTIPLIER_BY_GUESSES[round.guesses.length] ?? 1.0;
}
