import {
  clearWordFillInSlot,
  placeWordFillInWord,
  resignWordFillInRound,
  startWordFillInRound,
  wordFillInClearProblem,
  wordFillInPlaceProblem,
  wordFillInTemplateSize,
  wordFillInView,
  type WordFillInClearProblem,
  type WordFillInGridKind,
  type WordFillInPlaceProblem,
  type WordFillInRound,
  type WordFillInView,
} from "./puzzles/word-fill-in";
import {
  isExpired,
  isPlayable,
  soloSnapshot,
  type SoloAttempt,
  type SoloSnapshot,
} from "./solo-attempt";
import { stakePressure } from "./stake-pressure";

export type AnteUpWordFillInTier = "quick" | "marathon";

export interface AnteUpWordFillInTierConfig {
  readonly timeLimitMs: number;
  readonly multiplier: number;
  readonly grid: WordFillInGridKind;
}

export const ANTE_UP_WORD_FILL_IN_TIERS: Readonly<Record<AnteUpWordFillInTier, AnteUpWordFillInTierConfig>> = {
  quick: { timeLimitMs: 6 * 60 * 1000, multiplier: 1.4, grid: "regular" },
  marathon: { timeLimitMs: 390 * 1000, multiplier: 2.2, grid: "large" },
};

const MARATHON_CLOCK_BY_PRESSURE: readonly [number, number, number, number] = [
  390 * 1000,
  390 * 1000,
  300 * 1000,
  230 * 1000,
];

export function anteUpWordFillInTerms(tier: AnteUpWordFillInTier, wager: number): AnteUpWordFillInTierConfig {
  const config = ANTE_UP_WORD_FILL_IN_TIERS[tier];
  if (tier !== "marathon") return config;
  return { ...config, timeLimitMs: MARATHON_CLOCK_BY_PRESSURE[stakePressure(wager)] };
}

export function isAnteUpWordFillInTier(value: unknown): value is AnteUpWordFillInTier {
  return value === "quick" || value === "marathon";
}

export interface AnteUpWordFillInAttempt extends SoloAttempt {
  tier: AnteUpWordFillInTier;
  round: WordFillInRound;
}

export function startAnteUpWordFillIn(
  tier: AnteUpWordFillInTier,
  wager: number,
  seed: number,
  now: Date,
): AnteUpWordFillInAttempt {
  const config = anteUpWordFillInTerms(tier, wager);
  return {
    tier,
    wager,
    multiplier: config.multiplier,
    timeLimitMs: config.timeLimitMs,
    round: startWordFillInRound(seed, config.grid),
    status: "active",
    startedAt: now.toISOString(),
  };
}

export function tickAnteUpWordFillIn(
  attempt: AnteUpWordFillInAttempt,
  now: Date,
): AnteUpWordFillInAttempt | null {
  if (!isExpired(attempt, attempt.round, now)) return null;
  return {
    ...attempt,
    round: resignWordFillInRound(attempt.round, now),
    status: "timed-out",
  };
}

export function anteUpWordFillInPlaceProblem(
  attempt: AnteUpWordFillInAttempt,
  slotIndex: number,
  word: string,
  now: Date,
): WordFillInPlaceProblem | null {
  return isPlayable(attempt, attempt.round, now) ? wordFillInPlaceProblem(attempt.round, slotIndex, word) : "finished";
}

export function placeAnteUpWordFillInWord(
  attempt: AnteUpWordFillInAttempt,
  slotIndex: number,
  word: string,
  now: Date,
): AnteUpWordFillInAttempt {
  if (anteUpWordFillInPlaceProblem(attempt, slotIndex, word, now)) return attempt;
  const round = placeWordFillInWord(attempt.round, slotIndex, word, now);
  return { ...attempt, round, status: round.status === "solved" ? "won" : "active" };
}

export function anteUpWordFillInClearProblem(
  attempt: AnteUpWordFillInAttempt,
  slotIndex: number,
  now: Date,
): WordFillInClearProblem | null {
  return isPlayable(attempt, attempt.round, now) ? wordFillInClearProblem(attempt.round, slotIndex) : "finished";
}

export function clearAnteUpWordFillInSlot(
  attempt: AnteUpWordFillInAttempt,
  slotIndex: number,
  now: Date,
): AnteUpWordFillInAttempt {
  if (anteUpWordFillInClearProblem(attempt, slotIndex, now)) return attempt;
  return { ...attempt, round: clearWordFillInSlot(attempt.round, slotIndex, now) };
}

export function resignAnteUpWordFillIn(
  attempt: AnteUpWordFillInAttempt,
  now: Date,
): AnteUpWordFillInAttempt {
  if (attempt.status !== "active") return attempt;
  return { ...attempt, round: resignWordFillInRound(attempt.round, now), status: "lost" };
}

export interface AnteUpWordFillInSnapshot extends SoloSnapshot {
  tier: AnteUpWordFillInTier;
  gridSize: number;
  board: WordFillInView;
}

export function toAnteUpWordFillInSnapshot(
  attempt: AnteUpWordFillInAttempt,
  meta: { id: string; version: number },
  now: Date,
): AnteUpWordFillInSnapshot {
  return {
    tier: attempt.tier,
    gridSize: wordFillInTemplateSize(attempt.round.templateIndex),
    board: wordFillInView(attempt.round),
    ...soloSnapshot(attempt, attempt.round, meta, now),
  };
}
