import "server-only";
import { randomUUID } from "crypto";
import {
  anteUpFillProblem,
  anteUpPayout,
  fillAnteUpCell,
  resignAnteUpAttempt,
  startAnteUpAttempt,
  tickAnteUpAttempt,
  toAnteUpSnapshot,
  type AnteUpAttempt,
  type AnteUpSnapshot,
} from "@/lib/arcade/ante-up";
import { isSudokuDifficulty, type SudokuDifficulty } from "@/lib/arcade/puzzles/sudoku";
import { SoloWagerError, createSoloWagerService } from "./solo-wager-service";

export const sudokuService = createSoloWagerService<AnteUpAttempt, AnteUpSnapshot, SudokuDifficulty>({
  game: "sudoku",
  ledgerReason: "ante_up_wager",
  payoutLog: "ante-up",
  openLog: "ante_up",
  limitName: "Ante Up",
  notStarted: "Start an attempt first.",
  movedOn: "That board moved on.",
  unplayable: "That attempt could not be played.",
  parseTier(value) {
    if (value === null || !isSudokuDifficulty(value)) throw new SoloWagerError("Not a real difficulty.", 400);
    return value;
  },
  deal: (difficulty, wager, now) => startAnteUpAttempt(difficulty, wager, randomUUID(), now),
  tick: tickAnteUpAttempt,
  resign: resignAnteUpAttempt,
  payout: (state) => (state.status === "won" ? anteUpPayout(state) : 0),
  snapshot: toAnteUpSnapshot,
});

export async function fillSudoku(
  token: string,
  input: { version: number; index: number; value: number },
  now = new Date(),
) {
  let correct = true;
  const result = await sudokuService.move(token, input.version, now, (state) => {
    const problem = anteUpFillProblem(state, input.index, input.value);
    if (problem) return problem === "finished" ? "This attempt is already over." : "That cell cannot take a digit.";
    const filled = fillAnteUpCell(state, input.index, input.value, now);
    correct = filled.correct;
    return filled.attempt;
  });
  // The mistake is already saved: a wrong digit has to cost something even though it is refused.
  if (!correct) throw new SoloWagerError("Not that one.", 409, { round: result.attempt });
  return result;
}
