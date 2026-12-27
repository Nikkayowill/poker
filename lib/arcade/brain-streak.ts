import type { RandomInt } from "@/lib/game/deck";
import { stakePressure, type StakePressure } from "@/lib/arcade/stake-pressure";

export type BrainStreakGame =
  | "sequence-recall"
  | "quick-math"
  | "pattern-predictor"
  | "trivia-blitz";

export type BrainStreakMode = "survival" | "sprint";

export interface BrainStreakRound {
  prompt: Record<string, unknown>;
  answer: string;
}

export interface StreakRung {
  min: number;
  multiplier: number;
}

export interface BrainStreakConfig {
  mode: BrainStreakMode;
  timeLimitMs?: number;
  maxMisses?: number;
  maxMissesByPressure?: Partial<Record<StakePressure, number>>;
  ladderByPressure?: Partial<Record<StakePressure, readonly StreakRung[]>>;
  nextRound: (score: number, randomInt: RandomInt, pressure: StakePressure | null) => BrainStreakRound;
  ladder: readonly StreakRung[];
}

/** Must stay within the ante_up_attempts.status CHECK. A "finished" status here once left every run stuck open. */
export type BrainStreakStatus = "active" | "won" | "lost";

export interface BrainStreakAttempt {
  game: BrainStreakGame;
  wager: number;
  mode: BrainStreakMode;
  ladder: readonly StreakRung[];
  score: number;
  misses?: number;
  maxMisses?: number | null;
  pressure?: StakePressure;
  round: BrainStreakRound;
  status: BrainStreakStatus;
  startedAt: string;
  expiresAt: string | null;
  finishedAt: string | null;
}

function normalize(answer: string): string {
  return answer.trim().toLowerCase();
}

export function streakMultiplierForScore(ladder: readonly StreakRung[], score: number): number {
  const rung = ladder.find((candidate) => score >= candidate.min);
  return rung?.multiplier ?? 0;
}

export function brainStreakMaxMisses(
  rules: Pick<BrainStreakConfig, "maxMisses" | "maxMissesByPressure">,
  pressure: StakePressure,
): number | null {
  return rules.maxMissesByPressure?.[pressure] ?? rules.maxMisses ?? null;
}

export function brainStreakLadder(
  rules: Pick<BrainStreakConfig, "ladder" | "ladderByPressure">,
  pressure: StakePressure,
): readonly StreakRung[] {
  return rules.ladderByPressure?.[pressure] ?? rules.ladder;
}

function finishedStatus(ladder: readonly StreakRung[], score: number): BrainStreakStatus {
  return streakMultiplierForScore(ladder, score) > 0 ? "won" : "lost";
}

export function startBrainStreakAttempt(
  game: BrainStreakGame,
  config: BrainStreakConfig,
  wager: number,
  randomInt: RandomInt,
  now: Date,
): BrainStreakAttempt {
  const pressure = stakePressure(wager);
  return {
    game,
    wager,
    mode: config.mode,
    ladder: brainStreakLadder(config, pressure),
    score: 0,
    misses: 0,
    maxMisses: brainStreakMaxMisses(config, pressure),
    pressure,
    round: config.nextRound(0, randomInt, pressure),
    status: "active",
    startedAt: now.toISOString(),
    expiresAt:
      config.mode === "sprint" && config.timeLimitMs
        ? new Date(now.getTime() + config.timeLimitMs).toISOString()
        : null,
    finishedAt: null,
  };
}

export function tickBrainStreakAttempt(attempt: BrainStreakAttempt, now: Date): BrainStreakAttempt | null {
  if (attempt.status !== "active") return null;
  if (!attempt.expiresAt) return null;
  if (now.getTime() < Date.parse(attempt.expiresAt)) return null;
  return { ...attempt, status: finishedStatus(attempt.ladder, attempt.score), finishedAt: attempt.expiresAt };
}

export interface BrainStreakAnswerResult {
  attempt: BrainStreakAttempt;
  correct: boolean;
}

export function answerBrainStreakRound(
  attempt: BrainStreakAttempt,
  config: BrainStreakConfig,
  given: string,
  randomInt: RandomInt,
  now: Date,
): BrainStreakAnswerResult {
  if (attempt.status !== "active") return { attempt, correct: false };

  const correct = normalize(given) === normalize(attempt.round.answer);
  if (!correct && config.mode === "survival") {
    return {
      attempt: { ...attempt, status: finishedStatus(attempt.ladder, attempt.score), finishedAt: now.toISOString() },
      correct,
    };
  }

  const score = correct ? attempt.score + 1 : attempt.score;
  const misses = (attempt.misses ?? 0) + (correct ? 0 : 1);
  if (attempt.maxMisses && misses >= attempt.maxMisses) {
    return {
      attempt: { ...attempt, score, misses, status: finishedStatus(attempt.ladder, score), finishedAt: now.toISOString() },
      correct,
    };
  }
  return {
    attempt: { ...attempt, score, misses, round: config.nextRound(score, randomInt, attempt.pressure ?? null) },
    correct,
  };
}

export function resignBrainStreakAttempt(attempt: BrainStreakAttempt, now: Date): BrainStreakAttempt {
  if (attempt.status !== "active") return attempt;
  return { ...attempt, status: finishedStatus(attempt.ladder, attempt.score), finishedAt: now.toISOString() };
}

export function brainStreakPayout(attempt: Pick<BrainStreakAttempt, "wager" | "score" | "ladder" | "status">): number {
  if (attempt.status === "active") return 0;
  return Math.round(attempt.wager * streakMultiplierForScore(attempt.ladder, attempt.score));
}

export interface BrainStreakSnapshot {
  id: string;
  game: BrainStreakGame;
  wager: number;
  version: number;
  status: BrainStreakStatus;
  score: number;
  misses: number;
  maxMisses: number | null;
  pressure: StakePressure;
  ladder: readonly StreakRung[];
  prompt: Record<string, unknown>;
  startedAt: string;
  expiresAt: string | null;
  msRemaining: number | null;
  payout: number;
}

/** Sends the prompt, never `round.answer`. */
export function toBrainStreakSnapshot(
  attempt: BrainStreakAttempt,
  meta: { id: string; version: number },
  now: Date,
): BrainStreakSnapshot {
  return {
    id: meta.id,
    game: attempt.game,
    wager: attempt.wager,
    version: meta.version,
    status: attempt.status,
    score: attempt.score,
    misses: attempt.misses ?? 0,
    maxMisses: attempt.maxMisses ?? null,
    pressure: attempt.pressure ?? 0,
    ladder: attempt.ladder,
    prompt: attempt.round.prompt,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    msRemaining: attempt.expiresAt ? Math.max(0, Date.parse(attempt.expiresAt) - now.getTime()) : null,
    payout: brainStreakPayout(attempt),
  };
}

export interface SequenceRecallBand {
  pads: number;
  startLength: number;
  flashMs: number;
  gapMs: number;
}

/** For runs stored before stake bands existed. */
export const SEQUENCE_RECALL_LEGACY_BAND: SequenceRecallBand = { pads: 4, startLength: 3, flashMs: 550, gapMs: 200 };

export const SEQUENCE_RECALL_BANDS: Record<StakePressure, SequenceRecallBand> = {
  0: { pads: 4, startLength: 2, flashMs: 400, gapMs: 160 },
  1: { pads: 4, startLength: 3, flashMs: 250, gapMs: 100 },
  2: { pads: 6, startLength: 3, flashMs: 200, gapMs: 80 },
  3: { pads: 6, startLength: 4, flashMs: 175, gapMs: 70 },
};

export const BRAIN_STREAK_RULES: Record<BrainStreakGame, Omit<BrainStreakConfig, "nextRound">> = {
  "sequence-recall": {
    mode: "survival",
    ladder: [
      { min: 9, multiplier: 3 },
      { min: 7, multiplier: 2 },
      { min: 5, multiplier: 1.3 },
      { min: 3, multiplier: 0.8 },
    ],
  },
  "quick-math": {
    mode: "sprint",
    timeLimitMs: 60_000,
    maxMissesByPressure: { 3: 3 },
    ladder: [
      { min: 20, multiplier: 3 },
      { min: 15, multiplier: 2 },
      { min: 10, multiplier: 1.3 },
      { min: 5, multiplier: 0.8 },
    ],
  },
  "pattern-predictor": {
    mode: "survival",
    ladder: [
      { min: 15, multiplier: 4 },
      { min: 10, multiplier: 2.5 },
      { min: 6, multiplier: 1.6 },
      { min: 3, multiplier: 1 },
    ],
  },
  "trivia-blitz": {
    mode: "sprint",
    timeLimitMs: 45_000,
    maxMisses: 3,
    ladder: [
      { min: 20, multiplier: 2.5 },
      { min: 15, multiplier: 1.8 },
      { min: 10, multiplier: 1.2 },
      { min: 7, multiplier: 0.7 },
    ],
    ladderByPressure: {
      1: [
        { min: 24, multiplier: 2.5 },
        { min: 19, multiplier: 1.8 },
        { min: 15, multiplier: 1.2 },
        { min: 11, multiplier: 0.7 },
      ],
      2: [
        { min: 28, multiplier: 2.5 },
        { min: 24, multiplier: 1.8 },
        { min: 20, multiplier: 1.2 },
        { min: 15, multiplier: 0.7 },
      ],
      3: [
        { min: 33, multiplier: 2.5 },
        { min: 30, multiplier: 1.8 },
        { min: 27, multiplier: 1.2 },
        { min: 22, multiplier: 0.7 },
      ],
    },
  },
};
