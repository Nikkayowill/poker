import {
  chordMinesweeperCell,
  minesweeperChordProblem,
  minesweeperFlagProblem,
  minesweeperRevealProblem,
  minesweeperView,
  resignMinesweeperRound,
  revealMinesweeperCell,
  startMinesweeperRound,
  toggleMinesweeperFlag,
  type MinesweeperDifficulty,
  type MinesweeperMoveProblem,
  type MinesweeperRound,
  type MinesweeperView,
} from "./puzzles/minesweeper";
import {
  isExpired,
  isPlayable,
  rankedTimeLimit,
  type RankedTier,
  soloSnapshot,
  type SoloAttempt,
  type SoloSnapshot,
} from "./solo-attempt";

/** Tuned by ante-up-calibration.test.ts. */
export const ANTE_UP_MINESWEEPER_TIERS: Readonly<
  Record<MinesweeperDifficulty, RankedTier>
> = {
  beginner: { timeLimitMs: 3 * 60_000, rankedTimeLimitMs: 3 * 60_000, multiplier: 1.1 },
  intermediate: { timeLimitMs: 5 * 60_000, rankedTimeLimitMs: 2 * 60_000, multiplier: 1.8 },
  expert: { timeLimitMs: 10 * 60_000, rankedTimeLimitMs: 150_000, multiplier: 3 },
  master: { timeLimitMs: 12 * 60_000, rankedTimeLimitMs: 100_000, multiplier: 4.5 },
};

export function anteUpMinesweeperTimeLimitMs(difficulty: MinesweeperDifficulty, wager: number): number {
  return rankedTimeLimit(ANTE_UP_MINESWEEPER_TIERS[difficulty], wager);
}

export interface AnteUpMinesweeperAttempt extends SoloAttempt {
  difficulty: MinesweeperDifficulty;
  board: MinesweeperRound;
}

export function startAnteUpMinesweeper(
  difficulty: MinesweeperDifficulty,
  wager: number,
  seed: number,
  now: Date,
): AnteUpMinesweeperAttempt {
  const tier = ANTE_UP_MINESWEEPER_TIERS[difficulty];
  return {
    difficulty,
    wager,
    multiplier: tier.multiplier,
    timeLimitMs: anteUpMinesweeperTimeLimitMs(difficulty, wager),
    board: startMinesweeperRound(difficulty, seed),
    status: "active",
    startedAt: now.toISOString(),
  };
}

export function tickAnteUpMinesweeper(
  attempt: AnteUpMinesweeperAttempt,
  now: Date,
): AnteUpMinesweeperAttempt | null {
  if (!isExpired(attempt, attempt.board, now)) return null;
  return {
    ...attempt,
    board: resignMinesweeperRound(attempt.board, now),
    status: "timed-out",
  };
}

export function anteUpMinesweeperRevealProblem(
  attempt: AnteUpMinesweeperAttempt,
  index: number,
  now: Date,
): MinesweeperMoveProblem | null {
  return isPlayable(attempt, attempt.board, now) ? minesweeperRevealProblem(attempt.board, index) : "finished";
}

export function anteUpMinesweeperFlagProblem(
  attempt: AnteUpMinesweeperAttempt,
  index: number,
  now: Date,
): MinesweeperMoveProblem | null {
  return isPlayable(attempt, attempt.board, now) ? minesweeperFlagProblem(attempt.board, index) : "finished";
}

export function anteUpMinesweeperChordProblem(
  attempt: AnteUpMinesweeperAttempt,
  index: number,
  now: Date,
): MinesweeperMoveProblem | null {
  return isPlayable(attempt, attempt.board, now) ? minesweeperChordProblem(attempt.board, index) : "finished";
}

function afterMove(
  attempt: AnteUpMinesweeperAttempt,
  board: MinesweeperRound,
): AnteUpMinesweeperAttempt {
  if (board.status === "cleared") return { ...attempt, board, status: "won" };
  if (board.status === "lost") return { ...attempt, board, status: "lost" };
  return { ...attempt, board, status: "active" };
}

export function revealAnteUpMinesweeperCell(
  attempt: AnteUpMinesweeperAttempt,
  index: number,
  now: Date,
): AnteUpMinesweeperAttempt {
  if (anteUpMinesweeperRevealProblem(attempt, index, now)) return attempt;
  return afterMove(attempt, revealMinesweeperCell(attempt.board, index, now));
}

export function flagAnteUpMinesweeperCell(
  attempt: AnteUpMinesweeperAttempt,
  index: number,
  now: Date,
): AnteUpMinesweeperAttempt {
  if (anteUpMinesweeperFlagProblem(attempt, index, now)) return attempt;
  return { ...attempt, board: toggleMinesweeperFlag(attempt.board, index) };
}

export function chordAnteUpMinesweeperCell(
  attempt: AnteUpMinesweeperAttempt,
  index: number,
  now: Date,
): AnteUpMinesweeperAttempt {
  if (anteUpMinesweeperChordProblem(attempt, index, now)) return attempt;
  return afterMove(attempt, chordMinesweeperCell(attempt.board, index, now));
}

export function resignAnteUpMinesweeper(
  attempt: AnteUpMinesweeperAttempt,
  now: Date,
): AnteUpMinesweeperAttempt {
  if (attempt.status !== "active") return attempt;
  return { ...attempt, board: resignMinesweeperRound(attempt.board, now), status: "lost" };
}

export interface AnteUpMinesweeperSnapshot extends SoloSnapshot {
  difficulty: MinesweeperDifficulty;
  board: MinesweeperView;
}

export function toAnteUpMinesweeperSnapshot(
  attempt: AnteUpMinesweeperAttempt,
  meta: { id: string; version: number },
  now: Date,
): AnteUpMinesweeperSnapshot {
  return {
    difficulty: attempt.difficulty,
    board: minesweeperView(attempt.board),
    ...soloSnapshot(attempt, attempt.board, meta, now),
  };
}
