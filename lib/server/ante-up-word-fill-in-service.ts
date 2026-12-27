import "server-only";
import { randomInt } from "crypto";
import {
  anteUpWordFillInClearProblem,
  anteUpWordFillInPlaceProblem,
  clearAnteUpWordFillInSlot,
  isAnteUpWordFillInTier,
  placeAnteUpWordFillInWord,
  resignAnteUpWordFillIn,
  startAnteUpWordFillIn,
  tickAnteUpWordFillIn,
  toAnteUpWordFillInSnapshot,
  type AnteUpWordFillInAttempt,
  type AnteUpWordFillInSnapshot,
  type AnteUpWordFillInTier,
} from "@/lib/arcade/ante-up-word-fill-in";
import type { WordFillInClearProblem, WordFillInPlaceProblem } from "@/lib/arcade/puzzles/word-fill-in";
import { multiplierPayout } from "@/lib/arcade/solo-attempt";
import { SoloWagerError, createSoloWagerService } from "./solo-wager-service";

export const wordFillInService = createSoloWagerService<
  AnteUpWordFillInAttempt,
  AnteUpWordFillInSnapshot,
  AnteUpWordFillInTier
>({
  game: "word-fill-in",
  ledgerReason: "ante_up_word_fill_in_wager",
  payoutLog: "ante-up-word-fill-in",
  openLog: "ante_up_word_fill_in",
  limitName: "Ante Up",
  notStarted: "Start an attempt first.",
  movedOn: "That grid moved on.",
  unplayable: "That attempt could not be played.",
  parseTier(value) {
    if (!isAnteUpWordFillInTier(value)) throw new SoloWagerError("Pick a clock.", 400);
    return value;
  },
  deal: (tier, wager, now) => startAnteUpWordFillIn(tier, wager, randomInt(2 ** 31), now),
  tick: tickAnteUpWordFillIn,
  resign: resignAnteUpWordFillIn,
  payout: multiplierPayout,
  snapshot: toAnteUpWordFillInSnapshot,
});

const REFUSALS: Record<WordFillInPlaceProblem | WordFillInClearProblem, string> = {
  finished: "This attempt is already over.",
  "not-in-list": "That word is not on the list.",
  "wrong-length": "That word does not fit that slot.",
  "no-change": "That word is already there.",
  "already-empty": "That slot is already empty.",
  "no-slot": "That slot is not on the grid.",
};

export type WordFillInMove = { version: number; slot: number } & (
  | { action: "place"; word: string }
  | { action: "clear" }
);

export async function playWordFillIn(token: string, input: WordFillInMove, now = new Date()) {
  return wordFillInService.move(token, input.version, now, (state) => {
    if (input.action === "clear") {
      const problem = anteUpWordFillInClearProblem(state, input.slot, now);
      return problem ? REFUSALS[problem] : clearAnteUpWordFillInSlot(state, input.slot, now);
    }
    const problem = anteUpWordFillInPlaceProblem(state, input.slot, input.word, now);
    return problem ? REFUSALS[problem] : placeAnteUpWordFillInWord(state, input.slot, input.word, now);
  });
}
