import "server-only";
import { randomInt } from "crypto";
import {
  anteUpMinesweeperChordProblem,
  anteUpMinesweeperFlagProblem,
  anteUpMinesweeperRevealProblem,
  chordAnteUpMinesweeperCell,
  flagAnteUpMinesweeperCell,
  resignAnteUpMinesweeper,
  revealAnteUpMinesweeperCell,
  startAnteUpMinesweeper,
  tickAnteUpMinesweeper,
  toAnteUpMinesweeperSnapshot,
  type AnteUpMinesweeperAttempt,
  type AnteUpMinesweeperSnapshot,
} from "@/lib/arcade/ante-up-minesweeper";
import {
  isMinesweeperDifficulty,
  type MinesweeperDifficulty,
  type MinesweeperMoveProblem,
} from "@/lib/arcade/puzzles/minesweeper";
import { multiplierPayout } from "@/lib/arcade/solo-attempt";
import { SoloWagerError, createSoloWagerService } from "./solo-wager-service";

export const minesweeperService = createSoloWagerService<
  AnteUpMinesweeperAttempt,
  AnteUpMinesweeperSnapshot,
  MinesweeperDifficulty
>({
  game: "minesweeper",
  ledgerReason: "ante_up_minesweeper_wager",
  payoutLog: "ante-up-minesweeper",
  openLog: "ante_up_minesweeper",
  limitName: "Ante Up",
  notStarted: "Start an attempt first.",
  movedOn: "That board moved on.",
  unplayable: "That attempt could not be played.",
  parseTier(value) {
    if (!isMinesweeperDifficulty(value)) throw new SoloWagerError("Pick a difficulty.", 400);
    return value;
  },
  deal: (difficulty, wager, now) => startAnteUpMinesweeper(difficulty, wager, randomInt(2 ** 31), now),
  tick: tickAnteUpMinesweeper,
  resign: resignAnteUpMinesweeper,
  payout: multiplierPayout,
  snapshot: toAnteUpMinesweeperSnapshot,
});

const REFUSALS: Record<MinesweeperMoveProblem, string> = {
  finished: "This attempt is already over.",
  "already-open": "That square is already open.",
  flagged: "Unflag that square first.",
  "not-open": "Open that square first.",
  "flags-do-not-match": "Flag exactly that many mines around it first.",
  "out-of-bounds": "That square is not on the board.",
};

const MOVES = {
  reveal: { problem: anteUpMinesweeperRevealProblem, apply: revealAnteUpMinesweeperCell },
  flag: { problem: anteUpMinesweeperFlagProblem, apply: flagAnteUpMinesweeperCell },
  chord: { problem: anteUpMinesweeperChordProblem, apply: chordAnteUpMinesweeperCell },
};

export async function playMinesweeper(
  token: string,
  input: { version: number; action: keyof typeof MOVES; index: number },
  now = new Date(),
) {
  const { problem: problemOf, apply } = MOVES[input.action];
  return minesweeperService.move(token, input.version, now, (state) => {
    const problem = problemOf(state, input.index, now);
    return problem ? REFUSALS[problem] : apply(state, input.index, now);
  });
}
