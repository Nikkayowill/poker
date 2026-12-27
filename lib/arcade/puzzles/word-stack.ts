export const WORD_STACK_WORD_LENGTH = 5;
export const WORD_STACK_MAX_GUESSES = 6;

export type WordStackTile = "correct" | "present" | "absent";

export type WordStackStatus = "active" | "won" | "lost";

export type WordStackWordTier = 1 | 2 | 3;

export interface WordStackRound {
  answer: string;
  guesses: string[];
  results: WordStackTile[][];
  status: WordStackStatus;
  wordTier?: WordStackWordTier;
}

export type WordStackGuessProblem = "finished" | "length" | "letters";

export function normalizeGuess(guess: string): string {
  return guess.trim().toLowerCase();
}

export function wordStackGuessProblem(round: WordStackRound, guess: string): WordStackGuessProblem | null {
  if (round.status !== "active") return "finished";
  const word = normalizeGuess(guess);
  if (word.length !== WORD_STACK_WORD_LENGTH) return "length";
  if (!/^[a-z]+$/.test(word)) return "letters";
  return null;
}

/**
 * Two passes: greens claim their letters first, then yellows share what is left. In one pass, a
 * letter guessed twice shows as twice in an answer that has it once.
 */
export function scoreWordStackGuess(guess: string, answer: string): WordStackTile[] {
  const guessed = normalizeGuess(guess).split("");
  const target = normalizeGuess(answer).split("");
  const tiles: WordStackTile[] = guessed.map(() => "absent");

  const unclaimed = new Map<string, number>();
  guessed.forEach((letter, index) => {
    if (letter === target[index]) {
      tiles[index] = "correct";
      return;
    }
    const answerLetter = target[index];
    if (answerLetter !== undefined) {
      unclaimed.set(answerLetter, (unclaimed.get(answerLetter) ?? 0) + 1);
    }
  });

  guessed.forEach((letter, index) => {
    if (tiles[index] === "correct") return;
    const left = unclaimed.get(letter) ?? 0;
    if (left > 0) {
      tiles[index] = "present";
      unclaimed.set(letter, left - 1);
    }
  });

  return tiles;
}

export function startWordStackRound(answer: string): WordStackRound {
  const word = normalizeGuess(answer);
  if (word.length !== WORD_STACK_WORD_LENGTH || !/^[a-z]+$/.test(word)) {
    throw new Error(`Not a playable answer: ${answer}`);
  }
  return { answer: word, guesses: [], results: [], status: "active" };
}

export function submitWordStackGuess(round: WordStackRound, guess: string): WordStackRound {
  if (wordStackGuessProblem(round, guess)) return round;

  const word = normalizeGuess(guess);
  const tiles = scoreWordStackGuess(word, round.answer);
  const guesses = [...round.guesses, word];
  const results = [...round.results, tiles];
  const status: WordStackStatus =
    word === round.answer ? "won" : guesses.length >= WORD_STACK_MAX_GUESSES ? "lost" : "active";

  return { ...round, guesses, results, status };
}

export function wordStackKeyboardState(round: WordStackRound): Record<string, WordStackTile> {
  const rank: Record<WordStackTile, number> = { absent: 0, present: 1, correct: 2 };
  const state: Record<string, WordStackTile> = {};
  round.guesses.forEach((guess, index) => {
    guess.split("").forEach((letter, position) => {
      const tile = round.results[index]?.[position];
      if (!tile) return;
      const known = state[letter];
      if (!known || rank[tile] > rank[known]) state[letter] = tile;
    });
  });
  return state;
}

export interface WordStackSnapshot {
  day: string;
  puzzleNumber: number;
  version: number;
  guesses: string[];
  results: WordStackTile[][];
  status: WordStackStatus;
  /** Null until the round is over. */
  answer: string | null;
  keyboard: Record<string, WordStackTile>;
  wordLength: number;
  maxGuesses: number;
  wordTier: WordStackWordTier | null;
}

export function toWordStackSnapshot(
  round: WordStackRound,
  meta: { day: string; puzzleNumber: number; version: number },
): WordStackSnapshot {
  return {
    day: meta.day,
    puzzleNumber: meta.puzzleNumber,
    version: meta.version,
    guesses: [...round.guesses],
    results: round.results.map((row) => [...row]),
    status: round.status,
    answer: round.status === "active" ? null : round.answer,
    keyboard: wordStackKeyboardState(round),
    wordLength: WORD_STACK_WORD_LENGTH,
    maxGuesses: WORD_STACK_MAX_GUESSES,
    wordTier: round.wordTier ?? null,
  };
}
