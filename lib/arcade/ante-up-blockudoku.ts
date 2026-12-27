import {
  blockudokuPlacementProblem,
  blockudokuView,
  placeBlockudokuPiece,
  resignBlockudokuRound,
  startBlockudokuRound,
  type BlockudokuMoveProblem,
  type BlockudokuPieceSet,
  type BlockudokuRound,
  type BlockudokuView,
} from "./puzzles/blockudoku";
import {
  isExpired,
  isPlayable,
  soloSnapshot,
  type SoloAttempt,
  type SoloSnapshot,
} from "./solo-attempt";
import { stakePressure } from "./stake-pressure";

export type BlockudokuDifficulty = "casual" | "standard" | "hardcore";

export interface AnteUpBlockudokuTier {
  readonly targetScore: number;
  readonly timeLimitMs: number;
  readonly multiplier: number;
  readonly pieceSet: BlockudokuPieceSet;
}

/** Targets are score rates a simulated player reaches; raising one without the clock makes a tier unwinnable. */
export const ANTE_UP_BLOCKUDOKU_TIERS: Readonly<Record<BlockudokuDifficulty, AnteUpBlockudokuTier>> = {
  casual: { targetScore: 150, timeLimitMs: 5 * 60 * 1000, multiplier: 1.2, pieceSet: "classic" },
  standard: { targetScore: 1800, timeLimitMs: 9 * 60 * 1000, multiplier: 2, pieceSet: "big" },
  hardcore: { targetScore: 2500, timeLimitMs: 9 * 60 * 1000, multiplier: 3.5, pieceSet: "expert" },
};

/** What a "hardcore" run becomes at the top stake band. */
export const ANTE_UP_BLOCKUDOKU_GRANDMASTER: AnteUpBlockudokuTier = {
  targetScore: 3500,
  timeLimitMs: 9 * 60 * 1000,
  multiplier: 3.5,
  pieceSet: "master",
};

export function anteUpBlockudokuTerms(difficulty: BlockudokuDifficulty, wager: number): AnteUpBlockudokuTier {
  if (difficulty === "hardcore" && stakePressure(wager) === 3) return ANTE_UP_BLOCKUDOKU_GRANDMASTER;
  return ANTE_UP_BLOCKUDOKU_TIERS[difficulty];
}

export function isBlockudokuDifficulty(value: unknown): value is BlockudokuDifficulty {
  return value === "casual" || value === "standard" || value === "hardcore";
}

export interface AnteUpBlockudokuAttempt extends SoloAttempt {
  difficulty: BlockudokuDifficulty;
  targetScore: number;
  board: BlockudokuRound;
}

export function startAnteUpBlockudoku(
  difficulty: BlockudokuDifficulty,
  wager: number,
  seed: number,
  now: Date,
): AnteUpBlockudokuAttempt {
  const tier = anteUpBlockudokuTerms(difficulty, wager);
  return {
    difficulty,
    wager,
    multiplier: tier.multiplier,
    targetScore: tier.targetScore,
    timeLimitMs: tier.timeLimitMs,
    board: startBlockudokuRound(seed, tier.pieceSet),
    status: "active",
    startedAt: now.toISOString(),
  };
}

export function tickAnteUpBlockudoku(
  attempt: AnteUpBlockudokuAttempt,
  now: Date,
): AnteUpBlockudokuAttempt | null {
  if (!isExpired(attempt, attempt.board, now)) return null;
  return {
    ...attempt,
    board: resignBlockudokuRound(attempt.board, now),
    status: "timed-out",
  };
}

export function anteUpBlockudokuPlacementProblem(
  attempt: AnteUpBlockudokuAttempt,
  slot: number,
  anchorRow: number,
  anchorCol: number,
  now: Date,
): BlockudokuMoveProblem | null {
  return isPlayable(attempt, attempt.board, now) ? blockudokuPlacementProblem(attempt.board, slot, anchorRow, anchorCol) : "finished";
}

function afterMove(
  attempt: AnteUpBlockudokuAttempt,
  board: BlockudokuRound,
): AnteUpBlockudokuAttempt {
  if (board.score >= attempt.targetScore) return { ...attempt, board, status: "won" };
  if (board.status === "over") return { ...attempt, board, status: "lost" };
  return { ...attempt, board, status: "active" };
}

export function placeAnteUpBlockudokuPiece(
  attempt: AnteUpBlockudokuAttempt,
  slot: number,
  anchorRow: number,
  anchorCol: number,
  now: Date,
  entropy = 0,
): AnteUpBlockudokuAttempt {
  if (anteUpBlockudokuPlacementProblem(attempt, slot, anchorRow, anchorCol, now)) return attempt;
  return afterMove(attempt, placeBlockudokuPiece(attempt.board, slot, anchorRow, anchorCol, now, entropy));
}

export function resignAnteUpBlockudoku(
  attempt: AnteUpBlockudokuAttempt,
  now: Date,
): AnteUpBlockudokuAttempt {
  if (attempt.status !== "active") return attempt;
  return { ...attempt, board: resignBlockudokuRound(attempt.board, now), status: "lost" };
}

export interface AnteUpBlockudokuSnapshot extends SoloSnapshot {
  difficulty: BlockudokuDifficulty;
  targetScore: number;
  board: BlockudokuView;
}

export function toAnteUpBlockudokuSnapshot(
  attempt: AnteUpBlockudokuAttempt,
  meta: { id: string; version: number },
  now: Date,
): AnteUpBlockudokuSnapshot {
  return {
    difficulty: attempt.difficulty,
    targetScore: attempt.targetScore,
    board: blockudokuView(attempt.board),
    ...soloSnapshot(attempt, attempt.board, meta, now),
  };
}
