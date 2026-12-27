import "server-only";
import { randomInt } from "crypto";
import {
  brainWordGuessPayout,
  brainWordGuessProblem,
  guessBrainWordLetter,
  resignBrainWordGuess,
  startBrainWordGuess,
  toBrainWordGuessSnapshot,
  type BrainWordGuessAttempt,
  type BrainWordGuessProblem,
  type BrainWordGuessSnapshot,
} from "@/lib/arcade/brain-word-guess";
import { pickWordGuessWords } from "@/lib/arcade/brain-word-guess-words";
import { stakePressure } from "@/lib/arcade/stake-pressure";
import { createSoloWagerService } from "./solo-wager-service";

export const wordGuessService = createSoloWagerService<BrainWordGuessAttempt, BrainWordGuessSnapshot>({
  game: "word-guess",
  ledgerReason: "brain_word_guess_wager",
  payoutLog: "brain-word-guess",
  openLog: "brain-word-guess",
  limitName: "Word Guess",
  notStarted: "Start a word first.",
  movedOn: "That word moved on.",
  unplayable: "That word could not be played.",
  parseTier: () => null,
  deal: (_tier, wager, now) =>
    startBrainWordGuess(pickWordGuessWords((max) => randomInt(0, max), stakePressure(wager)), wager, now),
  resign: resignBrainWordGuess,
  payout: brainWordGuessPayout,
  snapshot: toBrainWordGuessSnapshot,
});

const REFUSALS: Record<BrainWordGuessProblem, string> = {
  finished: "This word is already over.",
  "already-guessed": "Already guessed that one.",
  "not-a-letter": "Guess a single letter.",
};

export async function guessWordGuess(token: string, input: { version: number; letter: string }, now = new Date()) {
  const letter = input.letter.toLowerCase();
  return wordGuessService.move(token, input.version, now, (state) => {
    const problem = brainWordGuessProblem(state, letter);
    return problem ? REFUSALS[problem] : guessBrainWordLetter(state, letter, now);
  });
}
