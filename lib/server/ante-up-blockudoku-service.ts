import "server-only";
import { randomInt } from "crypto";
import {
  anteUpBlockudokuPlacementProblem,
  isBlockudokuDifficulty,
  placeAnteUpBlockudokuPiece,
  resignAnteUpBlockudoku,
  startAnteUpBlockudoku,
  tickAnteUpBlockudoku,
  toAnteUpBlockudokuSnapshot,
  type AnteUpBlockudokuAttempt,
  type AnteUpBlockudokuSnapshot,
  type BlockudokuDifficulty,
} from "@/lib/arcade/ante-up-blockudoku";
import type { BlockudokuMoveProblem } from "@/lib/arcade/puzzles/blockudoku";
import { multiplierPayout } from "@/lib/arcade/solo-attempt";
import { SoloWagerError, createSoloWagerService } from "./solo-wager-service";

export const blockudokuService = createSoloWagerService<
  AnteUpBlockudokuAttempt,
  AnteUpBlockudokuSnapshot,
  BlockudokuDifficulty
>({
  game: "blockudoku",
  ledgerReason: "ante_up_blockudoku_wager",
  payoutLog: "ante-up-blockudoku",
  openLog: "ante_up_blockudoku",
  limitName: "Ante Up",
  notStarted: "Start an attempt first.",
  movedOn: "That board moved on.",
  unplayable: "That attempt could not be played.",
  parseTier(value) {
    if (!isBlockudokuDifficulty(value)) throw new SoloWagerError("Pick a difficulty.", 400);
    return value;
  },
  deal: (difficulty, wager, now) => startAnteUpBlockudoku(difficulty, wager, randomInt(2 ** 31), now),
  tick: tickAnteUpBlockudoku,
  resign: resignAnteUpBlockudoku,
  payout: multiplierPayout,
  snapshot: toAnteUpBlockudokuSnapshot,
});

const REFUSALS: Record<BlockudokuMoveProblem, string> = {
  finished: "This attempt is already over.",
  "invalid-slot": "That piece is already played.",
  "empty-slot": "That piece is already played.",
  occupied: "That piece does not fit there.",
  "out-of-bounds": "That piece would hang off the board.",
};

export async function placeBlockudoku(
  token: string,
  input: { version: number; slot: number; row: number; col: number },
  now = new Date(),
) {
  const { slot, row, col } = input;
  return blockudokuService.move(token, input.version, now, (state) => {
    const problem = anteUpBlockudokuPlacementProblem(state, slot, row, col, now);
    if (problem) return REFUSALS[problem];
    // Fresh entropy per placement: the pieces already dealt would otherwise let a player predict the next ones.
    return placeAnteUpBlockudokuPiece(state, slot, row, col, now, randomInt(2 ** 32));
  });
}
