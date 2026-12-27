import "server-only";
import { randomInt } from "crypto";
import {
  anteUpNonogramHintProblem,
  anteUpNonogramMarkProblem,
  anteUpNonogramUndoProblem,
  hintAnteUpNonogram,
  markAnteUpNonogramCell,
  resignAnteUpNonogram,
  startAnteUpNonogram,
  strokeAnteUpNonogram,
  tickAnteUpNonogram,
  toAnteUpNonogramSnapshot,
  undoAnteUpNonogram,
  type AnteUpNonogramAttempt,
  type AnteUpNonogramSnapshot,
} from "@/lib/arcade/ante-up-nonogram";
import { dealNonogram } from "@/lib/arcade/puzzles/nonogram-deal";
import {
  isNonogramDifficulty,
  type NonogramDifficulty,
  type NonogramHintProblem,
  type NonogramMark,
  type NonogramMoveProblem,
  type NonogramUndoProblem,
} from "@/lib/arcade/puzzles/nonogram";
import { multiplierPayout } from "@/lib/arcade/solo-attempt";
import { SoloWagerError, createSoloWagerService } from "./solo-wager-service";

export const nonogramService = createSoloWagerService<
  AnteUpNonogramAttempt,
  AnteUpNonogramSnapshot,
  NonogramDifficulty,
  { autoCross?: boolean }
>({
  game: "nonogram",
  ledgerReason: "ante_up_nonogram_wager",
  payoutLog: "ante-up-nonogram",
  openLog: "ante_up_nonogram",
  limitName: "Ante Up",
  notStarted: "Start an attempt first.",
  movedOn: "That board moved on.",
  unplayable: "That attempt could not be played.",
  parseTier(value) {
    if (!isNonogramDifficulty(value)) throw new SoloWagerError("Pick a size.", 400);
    return value;
  },
  deal(difficulty, wager, now, options) {
    const seed = randomInt(2 ** 31);
    return startAnteUpNonogram(difficulty, wager, seed, dealNonogram(seed, difficulty), now, options);
  },
  tick: tickAnteUpNonogram,
  resign: resignAnteUpNonogram,
  payout: multiplierPayout,
  snapshot: toAnteUpNonogramSnapshot,
});

const REFUSALS: Record<NonogramMoveProblem | NonogramUndoProblem | NonogramHintProblem, string> = {
  finished: "This attempt is already over.",
  "already-known": "That square is already settled.",
  "no-change": "That square already reads that way.",
  "out-of-bounds": "That square is not on the board.",
  "nothing-to-undo": "There is nothing to undo.",
  budget: "A hint costs a mistake, and that is your last one. This one is on you.",
  "nothing-left": "The picture is already finished.",
};

export type NonogramMove = { version: number } & (
  | { action: "mark"; index: number; mark: NonogramMark }
  | { action: "stroke"; indexes: readonly number[]; mark: NonogramMark }
  | { action: "undo" }
  | { action: "hint" }
);

function applyMove(state: AnteUpNonogramAttempt, input: NonogramMove, now: Date): AnteUpNonogramAttempt | string {
  switch (input.action) {
    case "mark": {
      const problem = anteUpNonogramMarkProblem(state, input.index, input.mark, now);
      return problem ? REFUSALS[problem] : markAnteUpNonogramCell(state, input.index, input.mark, now);
    }
    case "stroke":
      return strokeAnteUpNonogram(state, input.indexes, input.mark, now);
    case "undo": {
      const problem = anteUpNonogramUndoProblem(state, now);
      return problem ? REFUSALS[problem] : undoAnteUpNonogram(state, now);
    }
    case "hint": {
      const problem = anteUpNonogramHintProblem(state, now);
      return problem ? REFUSALS[problem] : hintAnteUpNonogram(state, now);
    }
  }
}

export async function playNonogram(token: string, input: NonogramMove, now = new Date()) {
  return nonogramService.move(token, input.version, now, (state) => applyMove(state, input, now));
}
