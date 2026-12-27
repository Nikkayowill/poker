import {
  fillSudokuCell,
  generateSudoku,
  startSudokuRound,
  sudokuFillProblem,
  type SudokuDifficulty,
  type SudokuFillProblem,
  type SudokuRound,
} from "./puzzles/sudoku";
import { rankedTimeLimit, type RankedTier, type SoloAttemptStatus } from "./solo-attempt";

export { MIN_ANTE_UP_WAGER } from "./ante-up-stakes";

/** Tuned by ante-up-calibration.test.ts. */
export const ANTE_UP_TIERS: Record<SudokuDifficulty, RankedTier> = {
  easy: { timeLimitMs: 8 * 60_000, rankedTimeLimitMs: 8 * 60_000, multiplier: 1.1 },
  medium: { timeLimitMs: 8 * 60_000, rankedTimeLimitMs: 7 * 60_000, multiplier: 1.6 },
  hard: { timeLimitMs: 9 * 60_000, rankedTimeLimitMs: 8 * 60_000, multiplier: 2.5 },
  expert: { timeLimitMs: 10 * 60_000, rankedTimeLimitMs: 10 * 60_000, multiplier: 4 },
};

export function anteUpTimeLimitMs(difficulty: SudokuDifficulty, wager: number): number {
  return rankedTimeLimit(ANTE_UP_TIERS[difficulty], wager);
}

/** The server says whether a digit is right, so without a cap a script could try all nine. */
export const ANTE_UP_MAX_MISTAKES = 3;

export interface AnteUpAttempt {
  difficulty: SudokuDifficulty;
  wager: number;
  multiplier: number;
  sudoku: SudokuRound;
  status: SoloAttemptStatus;
  startedAt: string;
  expiresAt: string;
  finishedAt: string | null;
}

export function startAnteUpAttempt(
  difficulty: SudokuDifficulty,
  wager: number,
  seed: string,
  now: Date,
): AnteUpAttempt {
  const tier = ANTE_UP_TIERS[difficulty];
  const board = generateSudoku(seed, difficulty);
  return {
    difficulty,
    wager,
    multiplier: tier.multiplier,
    sudoku: startSudokuRound(board, difficulty, now),
    status: "active",
    startedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + anteUpTimeLimitMs(difficulty, wager)).toISOString(),
    finishedAt: null,
  };
}

export function tickAnteUpAttempt(attempt: AnteUpAttempt, now: Date): AnteUpAttempt | null {
  if (attempt.status !== "active") return null;
  if (now.getTime() < Date.parse(attempt.expiresAt)) return null;
  return { ...attempt, status: "timed-out", finishedAt: attempt.expiresAt };
}

export function anteUpFillProblem(
  attempt: AnteUpAttempt,
  index: number,
  value: number,
): SudokuFillProblem | null {
  if (attempt.status !== "active") return "finished";
  return sudokuFillProblem(attempt.sudoku, index, value);
}

export function fillAnteUpCell(
  attempt: AnteUpAttempt,
  index: number,
  value: number,
  now: Date,
): { attempt: AnteUpAttempt; correct: boolean } {
  if (anteUpFillProblem(attempt, index, value)) return { attempt, correct: false };

  const { round, correct } = fillSudokuCell(attempt.sudoku, index, value, now);
  const won = round.status === "solved";
  const outOfMistakes = !correct && round.mistakes >= ANTE_UP_MAX_MISTAKES;
  return {
    attempt: {
      ...attempt,
      sudoku: round,
      status: won ? "won" : outOfMistakes ? "lost" : attempt.status,
      finishedAt: won || outOfMistakes ? now.toISOString() : attempt.finishedAt,
    },
    correct,
  };
}

export function resignAnteUpAttempt(attempt: AnteUpAttempt, now: Date): AnteUpAttempt {
  if (attempt.status !== "active") return attempt;
  return { ...attempt, status: "lost", finishedAt: now.toISOString() };
}

export function anteUpPayout(attempt: Pick<AnteUpAttempt, "wager" | "multiplier">): number {
  return Math.round(attempt.wager * attempt.multiplier);
}

export interface AnteUpSnapshot {
  id: string;
  difficulty: SudokuDifficulty;
  wager: number;
  multiplier: number;
  payout: number;
  version: number;
  status: SoloAttemptStatus;
  puzzle: number[];
  entries: number[];
  mistakes: number;
  maxMistakes: number;
  startedAt: string;
  expiresAt: string;
  msRemaining: number;
  timeLimitMs: number;
  elapsedMs: number;
}

export function toAnteUpSnapshot(
  attempt: AnteUpAttempt,
  meta: { id: string; version: number },
  now: Date,
): AnteUpSnapshot {
  return {
    id: meta.id,
    difficulty: attempt.difficulty,
    wager: attempt.wager,
    multiplier: attempt.multiplier,
    payout: anteUpPayout(attempt),
    version: meta.version,
    status: attempt.status,
    puzzle: [...attempt.sudoku.puzzle],
    entries: [...attempt.sudoku.entries],
    mistakes: attempt.sudoku.mistakes,
    maxMistakes: ANTE_UP_MAX_MISTAKES,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    msRemaining: Math.max(0, Date.parse(attempt.expiresAt) - now.getTime()),
    timeLimitMs: Math.max(0, Date.parse(attempt.expiresAt) - Date.parse(attempt.startedAt)),
    elapsedMs: Math.max(
      0,
      (attempt.finishedAt ? Date.parse(attempt.finishedAt) : now.getTime()) - Date.parse(attempt.startedAt),
    ),
  };
}
