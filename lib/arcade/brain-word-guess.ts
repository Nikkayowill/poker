import { stakePressure, type StakePressure } from "@/lib/arcade/stake-pressure";

const LETTER_FREQUENCY = "etaoinshrdlcumwfgypbvkjxqz";

export function wordGuessDifficulty(word: string): number {
  const letters = [...new Set(word)];
  const meanRank = letters.reduce((sum, letter) => sum + LETTER_FREQUENCY.indexOf(letter), 0) / letters.length;
  return meanRank - 1.5 * letters.length;
}

export interface WordGuessRung {
  maxMisses: number;
  multiplier: number;
}

export interface WordGuessBand {
  words: number;
  minDifficulty: number | null;
  ladder: readonly WordGuessRung[];
}

const rungs = (three: number, two: number, gain: number, floor: number): WordGuessRung[] => [
  { maxMisses: three, multiplier: 3 },
  { maxMisses: two, multiplier: 2 },
  { maxMisses: gain, multiplier: 1.3 },
  { maxMisses: floor, multiplier: 0.8 },
];

export const WORD_GUESS_BANDS: Record<StakePressure, WordGuessBand> = {
  0: { words: 1, minDifficulty: null, ladder: rungs(1, 3, 4, 5) },
  1: { words: 2, minDifficulty: -1, ladder: rungs(2, 5, 7, 9) },
  2: { words: 3, minDifficulty: 0, ladder: rungs(3, 6, 8, 10) },
  3: { words: 4, minDifficulty: 0, ladder: rungs(3, 5, 7, 9) },
};

/** For runs stored before the ladder was copied onto them. */
const LEGACY_LADDER = WORD_GUESS_BANDS[0].ladder;

export function wordGuessMissCap(ladder: readonly WordGuessRung[]): number {
  return ladder[ladder.length - 1].maxMisses + 1;
}

export type BrainWordGuessStatus = "active" | "won" | "lost";

export interface BrainWordGuessAttempt {
  wager: number;
  pressure?: StakePressure;
  ladder?: WordGuessRung[];
  word: string;
  queue?: string[];
  solved?: number;
  guessed: string[];
  misses: number;
  status: BrainWordGuessStatus;
  startedAt: string;
  finishedAt: string | null;
}

export function startBrainWordGuess(words: readonly string[], wager: number, now: Date): BrainWordGuessAttempt {
  const pressure = stakePressure(wager);
  const [word, ...queue] = words;
  return {
    wager,
    pressure,
    ladder: WORD_GUESS_BANDS[pressure].ladder.map((rung) => ({ ...rung })),
    word,
    queue,
    solved: 0,
    guessed: [],
    misses: 0,
    status: "active",
    startedAt: now.toISOString(),
    finishedAt: null,
  };
}

export type BrainWordGuessProblem = "finished" | "already-guessed" | "not-a-letter";

export function brainWordGuessProblem(attempt: BrainWordGuessAttempt, letter: string): BrainWordGuessProblem | null {
  if (attempt.status !== "active") return "finished";
  if (!/^[a-z]$/.test(letter)) return "not-a-letter";
  if (attempt.guessed.includes(letter)) return "already-guessed";
  return null;
}

export function wagerMultiplierForMisses(misses: number, ladder: readonly WordGuessRung[] = LEGACY_LADDER): number {
  return ladder.find((rung) => misses <= rung.maxMisses)?.multiplier ?? 0;
}

export function guessBrainWordLetter(attempt: BrainWordGuessAttempt, letter: string, now: Date): BrainWordGuessAttempt {
  if (brainWordGuessProblem(attempt, letter)) return attempt;

  const guessed = [...attempt.guessed, letter];
  const hit = attempt.word.includes(letter);
  const misses = attempt.misses + (hit ? 0 : 1);
  const solved = [...attempt.word].every((char) => guessed.includes(char));
  const queue = attempt.queue ?? [];

  if (solved && queue.length > 0) {
    const [word, ...rest] = queue;
    return { ...attempt, word, queue: rest, solved: (attempt.solved ?? 0) + 1, guessed: [], misses };
  }
  if (solved) return { ...attempt, guessed, misses, solved: (attempt.solved ?? 0) + 1, status: "won", finishedAt: now.toISOString() };
  if (misses >= wordGuessMissCap(attempt.ladder ?? LEGACY_LADDER)) {
    return { ...attempt, guessed, misses, status: "lost", finishedAt: now.toISOString() };
  }
  return { ...attempt, guessed, misses };
}

export function resignBrainWordGuess(attempt: BrainWordGuessAttempt, now: Date): BrainWordGuessAttempt {
  if (attempt.status !== "active") return attempt;
  return { ...attempt, status: "lost", finishedAt: now.toISOString() };
}

export function brainWordGuessPayout(
  attempt: Pick<BrainWordGuessAttempt, "wager" | "status" | "misses" | "ladder">,
): number {
  if (attempt.status !== "won") return 0;
  return Math.round(attempt.wager * wagerMultiplierForMisses(attempt.misses, attempt.ladder ?? LEGACY_LADDER));
}

export interface BrainWordGuessSnapshot {
  id: string;
  wager: number;
  version: number;
  status: BrainWordGuessStatus;
  revealed: string[];
  length: number;
  guessed: string[];
  misses: number;
  maxMisses: number;
  ladder: WordGuessRung[];
  wordNumber: number;
  wordCount: number;
  payout: number;
  word: string | null;
}

/** The word goes out only once the run is over. */
export function toBrainWordGuessSnapshot(
  attempt: BrainWordGuessAttempt,
  meta: { id: string; version: number },
): BrainWordGuessSnapshot {
  const over = attempt.status !== "active";
  const ladder = attempt.ladder ?? LEGACY_LADDER;
  const solved = attempt.solved ?? 0;
  const wordNumber = attempt.status === "won" ? solved : solved + 1;
  return {
    id: meta.id,
    wager: attempt.wager,
    version: meta.version,
    status: attempt.status,
    revealed: [...attempt.word].map((char) => (over || attempt.guessed.includes(char) ? char : "_")),
    length: attempt.word.length,
    guessed: [...attempt.guessed],
    misses: attempt.misses,
    maxMisses: wordGuessMissCap(ladder),
    ladder: ladder.map((rung) => ({ ...rung })),
    wordNumber: Math.max(1, wordNumber),
    wordCount: solved + (attempt.status === "won" ? 0 : 1) + (attempt.queue?.length ?? 0),
    payout: brainWordGuessPayout(attempt),
    word: over ? attempt.word : null,
  };
}
