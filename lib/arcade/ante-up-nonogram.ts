import {
  hintNonogramCell,
  markNonogramCell,
  markNonogramCells,
  nonogramHintProblem,
  nonogramMarkProblem,
  nonogramUndoProblem,
  nonogramView,
  resignNonogramRound,
  startNonogramRound,
  undoNonogram,
  type NonogramDeal,
  type NonogramDifficulty,
  type NonogramHintProblem,
  type NonogramMark,
  type NonogramMoveProblem,
  type NonogramRound,
  type NonogramUndoProblem,
  type NonogramView,
} from "./puzzles/nonogram";
import {
  isExpired,
  isPlayable,
  rankedTimeLimit,
  type RankedTier,
  soloSnapshot,
  type SoloAttempt,
  type SoloSnapshot,
} from "./solo-attempt";
import { stakePressure } from "./stake-pressure";

/** Tuned by ante-up-calibration.test.ts. */
export const ANTE_UP_NONOGRAM_TIERS: Readonly<Record<NonogramDifficulty, RankedTier>> = {
  easy: { timeLimitMs: 4 * 60_000, rankedTimeLimitMs: 4 * 60_000, multiplier: 1.05 },
  medium: { timeLimitMs: 10 * 60_000, rankedTimeLimitMs: 5 * 60_000, multiplier: 1.4 },
  hard: { timeLimitMs: 15 * 60_000, rankedTimeLimitMs: 9 * 60_000, multiplier: 2.2 },
  expert: { timeLimitMs: 20 * 60_000, rankedTimeLimitMs: 11 * 60_000, multiplier: 3.2 },
  master: { timeLimitMs: 30 * 60_000, rankedTimeLimitMs: 16 * 60_000, multiplier: 5 },
};

export function anteUpNonogramTimeLimitMs(difficulty: NonogramDifficulty, wager: number): number {
  return rankedTimeLimit(ANTE_UP_NONOGRAM_TIERS[difficulty], wager);
}

export interface AnteUpNonogramAttempt extends SoloAttempt {
  difficulty: NonogramDifficulty;
  board: NonogramRound;
}

export function anteUpNonogramAutoCrossAllowed(wager: number): boolean {
  return stakePressure(wager) < 2;
}

export function startAnteUpNonogram(
  difficulty: NonogramDifficulty,
  wager: number,
  seed: number,
  deal: NonogramDeal,
  now: Date,
  options: { autoCross?: boolean } = {},
): AnteUpNonogramAttempt {
  const tier = ANTE_UP_NONOGRAM_TIERS[difficulty];
  const autoCross = anteUpNonogramAutoCrossAllowed(wager) ? options.autoCross : false;
  return {
    difficulty,
    wager,
    multiplier: tier.multiplier,
    timeLimitMs: anteUpNonogramTimeLimitMs(difficulty, wager),
    board: startNonogramRound(difficulty, seed, deal, { autoCross }),
    status: "active",
    startedAt: now.toISOString(),
  };
}

export function tickAnteUpNonogram(
  attempt: AnteUpNonogramAttempt,
  now: Date,
): AnteUpNonogramAttempt | null {
  if (!isExpired(attempt, attempt.board, now)) return null;
  return {
    ...attempt,
    board: resignNonogramRound(attempt.board, now),
    status: "timed-out",
  };
}

export function anteUpNonogramMarkProblem(
  attempt: AnteUpNonogramAttempt,
  index: number,
  mark: NonogramMark,
  now: Date,
): NonogramMoveProblem | null {
  if (!isPlayable(attempt, attempt.board, now)) return "finished";
  return nonogramMarkProblem(attempt.board, index, mark);
}

function withBoard(attempt: AnteUpNonogramAttempt, board: NonogramRound): AnteUpNonogramAttempt {
  // The service only writes when the attempt itself changed, so a no-op stroke must hand it back as is.
  if (board === attempt.board) return attempt;
  if (board.status === "cleared") return { ...attempt, board, status: "won" };
  if (board.status === "lost") return { ...attempt, board, status: "lost" };
  return { ...attempt, board, status: "active" };
}

export function markAnteUpNonogramCell(
  attempt: AnteUpNonogramAttempt,
  index: number,
  mark: NonogramMark,
  now: Date,
): AnteUpNonogramAttempt {
  if (anteUpNonogramMarkProblem(attempt, index, mark, now)) return attempt;
  return withBoard(attempt, markNonogramCell(attempt.board, index, mark, now));
}

export function strokeAnteUpNonogram(
  attempt: AnteUpNonogramAttempt,
  indexes: readonly number[],
  mark: NonogramMark,
  now: Date,
): AnteUpNonogramAttempt {
  if (!isPlayable(attempt, attempt.board, now)) return attempt;
  const { round } = markNonogramCells(attempt.board, indexes, mark, now);
  return withBoard(attempt, round);
}

export function anteUpNonogramUndoProblem(
  attempt: AnteUpNonogramAttempt,
  now: Date,
): NonogramUndoProblem | null {
  if (!isPlayable(attempt, attempt.board, now)) return "finished";
  return nonogramUndoProblem(attempt.board);
}

export function undoAnteUpNonogram(
  attempt: AnteUpNonogramAttempt,
  now: Date,
): AnteUpNonogramAttempt {
  if (anteUpNonogramUndoProblem(attempt, now)) return attempt;
  return { ...attempt, board: undoNonogram(attempt.board) };
}

export function anteUpNonogramHintProblem(
  attempt: AnteUpNonogramAttempt,
  now: Date,
): NonogramHintProblem | null {
  if (!isPlayable(attempt, attempt.board, now)) return "finished";
  return nonogramHintProblem(attempt.board);
}

export function hintAnteUpNonogram(
  attempt: AnteUpNonogramAttempt,
  now: Date,
): AnteUpNonogramAttempt {
  if (anteUpNonogramHintProblem(attempt, now)) return attempt;
  return withBoard(attempt, hintNonogramCell(attempt.board, now));
}

export function resignAnteUpNonogram(
  attempt: AnteUpNonogramAttempt,
  now: Date,
): AnteUpNonogramAttempt {
  if (attempt.status !== "active") return attempt;
  return { ...attempt, board: resignNonogramRound(attempt.board, now), status: "lost" };
}

export interface AnteUpNonogramSnapshot extends SoloSnapshot {
  difficulty: NonogramDifficulty;
  board: NonogramView;
}

export function toAnteUpNonogramSnapshot(
  attempt: AnteUpNonogramAttempt,
  meta: { id: string; version: number },
  now: Date,
): AnteUpNonogramSnapshot {
  return {
    difficulty: attempt.difficulty,
    board: nonogramView(attempt.board),
    ...soloSnapshot(attempt, attempt.board, meta, now),
  };
}
