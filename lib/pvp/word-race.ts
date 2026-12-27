/**
 * Word Race: both players get the same scrambled word and the first to solve it wins the round. Either seat may
 * guess at any moment. The solution leaves the server only once its round is over.
 */

import { defineDuelGame, otherSeat, type DuelOutcome, type DuelSeat } from "./match-contract";
import { WORD_RACE_WORDS } from "./word-race-words";
import { WORD_RACE_REVEAL_MS, WORD_RACE_ROUND_MS } from "./word-race-timing";
import type { RandomInt } from "@/lib/game/deck";
import { secureRandomInt } from "./secure-random";

/** Odd, so a series rarely draws: a draw refunds both players. */
export const WORD_RACE_ROUNDS = 5;

export { WORD_RACE_REVEAL_MS, WORD_RACE_ROUND_MS } from "./word-race-timing";

export const WORD_RACE_LOCKOUT_MS = 1_500;

export interface WordRaceRound {
  /** The solution, lowercase. Never leaves the server before `endedAt`. */
  word: string;
  /** The same letters, shuffled. Seeded, and never equal to `word`. */
  scramble: string;
  hint: string;
  /** When this round opened, ms since epoch. */
  startedAt: number;
  /** Who solved it, or null for a push. */
  solvedBy: DuelSeat | null;
  /** When it ended, solved or timed out. Null while it is live. */
  endedAt: number | null;
}

export interface WordRaceState {
  rounds: WordRaceRound[];
  index: number;
  guesses: [string[], string[]];
  /** Each seat's lockout expiry in ms since epoch; 0 means free to guess. */
  lockedUntil: [number, number];
  wins: [number, number];
  resigned: DuelSeat | null;
  resignedAt: number | null;
}

/** A guess. The only move this game has. */
export interface WordRaceMove {
  guess: string;
}

export function scrambleWord(word: string, random: () => number): string {
  const letters = word.split("");
  for (let i = letters.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  if (letters.join("") !== word) return letters.join("");

  const different = letters.findIndex((letter) => letter !== letters[0]);
  if (different <= 0) return letters.join("");
  [letters[0], letters[different]] = [letters[different], letters[0]];
  return letters.join("");
}

export function normalizeWordRaceGuess(guess: string): string {
  return guess.replace(/\s+/g, "").toLowerCase();
}

/** The round on screen. Always a real round; `index` never runs off the end. */
function currentRound(state: WordRaceState): WordRaceRound {
  return state.rounds[state.index];
}

/** Rounds that have finished, solved or pushed. They run in order, so this counts them. */
function roundsPlayed(state: WordRaceState): number {
  return state.index + (currentRound(state).endedAt === null ? 0 : 1);
}

export function wordRaceDecided(state: WordRaceState): boolean {
  if (state.resigned !== null) return true;
  const left = state.rounds.length - roundsPlayed(state);
  if (left === 0) return true;
  return Math.abs(state.wins[0] - state.wins[1]) > left;
}

function cloneState(state: WordRaceState): WordRaceState {
  return {
    ...state,
    rounds: state.rounds.map((round) => ({ ...round })),
    guesses: [[...state.guesses[0]], [...state.guesses[1]]],
    lockedUntil: [state.lockedUntil[0], state.lockedUntil[1]],
    wins: [state.wins[0], state.wins[1]],
  };
}

function advance(state: WordRaceState, now: number): WordRaceState | null {
  let next: WordRaceState | null = null;
  for (let pass = 0; pass < state.rounds.length * 2 + 2; pass += 1) {
    const working = next ?? state;
    if (wordRaceDecided(working)) break;

    const round = currentRound(working);
    if (round.endedAt === null) {
      const deadline = round.startedAt + WORD_RACE_ROUND_MS;
      if (now < deadline) break;
      // A push: the round ends with solvedBy still null and neither score moves.
      next = cloneState(working);
      next.rounds[next.index].endedAt = deadline;
      continue;
    }

    const opensAt = round.endedAt + WORD_RACE_REVEAL_MS;
    if (now < opensAt) break;
    next = cloneState(working);
    next.index += 1;
    next.rounds[next.index].startedAt = opensAt;
    next.guesses = [[], []];
    next.lockedUntil = [0, 0];
  }
  return next;
}

export interface WordRaceRoundView {
  number: number;
  scramble: string;
  hint: string;
  length: number;
  phase: "playing" | "reveal";
  /** Milliseconds left in the current phase, derived from `now`. */
  remainingMs: number;
  solvedBy: DuelSeat | null;
  word?: string;
}

export interface WordRaceSnapshot {
  totalRounds: number;
  wins: [number, number];
  round: WordRaceRoundView;
  yourGuesses: string[];
  /** Milliseconds until the viewer may guess again; 0 when free. */
  yourLockoutMs: number;
  /** The count only, never what they typed. */
  opponentGuesses: number;
  opponentLocked: boolean;
  /** Finished rounds only, so their words are already public. */
  history: Array<{ number: number; word: string; solvedBy: DuelSeat | null }>;
  finished: boolean;
}

const UNIT_STEPS = 2 ** 32;

export function createWordRaceState(
  _seed: number,
  now: number,
  randomInt: RandomInt = secureRandomInt,
): WordRaceState {
  const random = () => randomInt(UNIT_STEPS) / UNIT_STEPS;
  const rounds: WordRaceRound[] = [];
  const drawn = new Set<number>();

  while (rounds.length < WORD_RACE_ROUNDS) {
    const pick = Math.floor(random() * WORD_RACE_WORDS.length);
    if (drawn.has(pick)) continue;
    drawn.add(pick);
    const entry = WORD_RACE_WORDS[pick];
    rounds.push({
      word: entry.word,
      scramble: scrambleWord(entry.word, random),
      hint: entry.hint,
      // Only round one is live at the start; the rest are stamped as they
      // open, from the previous round's end rather than from a wall clock.
      startedAt: rounds.length === 0 ? now : 0,
      solvedBy: null,
      endedAt: null,
    });
  }

  return {
    rounds,
    index: 0,
    guesses: [[], []],
    lockedUntil: [0, 0],
    wins: [0, 0],
    resigned: null,
    resignedAt: null,
  };
}

export const WORD_RACE_DUEL = defineDuelGame<WordRaceState, WordRaceMove, WordRaceSnapshot>({
  id: "word-race",
  label: "Word Race",

  createState: (seed, now) => createWordRaceState(seed, now),

  applyMove(state, seat, move, now) {
    const current = advance(state, now) ?? state;

    if (wordRaceDecided(current)) return { reject: "This match is over." };

    const round = currentRound(current);
    if (round.endedAt !== null) return { reject: "That round is over -- the next one is coming." };
    if (now < current.lockedUntil[seat]) return { reject: "Wait a moment before guessing again." };

    const guess = normalizeWordRaceGuess(typeof move?.guess === "string" ? move.guess : "");
    if (!/^[a-z]+$/.test(guess)) return { reject: "Letters only." };

    const next = cloneState(current);
    next.guesses[seat] = [...next.guesses[seat], guess];

    if (guess === round.word) {
      next.rounds[next.index].solvedBy = seat;
      next.rounds[next.index].endedAt = now;
      next.wins[seat] += 1;
      return { next };
    }

    next.lockedUntil[seat] = now + WORD_RACE_LOCKOUT_MS;
    return { next };
  },

  tick(state, now) {
    return advance(state, now);
  },

  result(state): DuelOutcome | null {
    if (state.resigned !== null) {
      return { winner: otherSeat(state.resigned), reason: "Resigned" };
    }
    if (!wordRaceDecided(state)) return null;

    const [first, second] = state.wins;
    if (first === second) return { winner: null, reason: `${first} - ${second}` };
    const winner: DuelSeat = first > second ? 0 : 1;
    const reason = `${Math.max(first, second)} - ${Math.min(first, second)}`;
    return { winner, reason };
  },

  snapshot(state, seat, now) {
    const current = advance(state, now) ?? state;
    const round = currentRound(current);
    const finished = wordRaceDecided(current);
    const revealed = round.endedAt !== null || finished;
    const phase: "playing" | "reveal" = round.endedAt === null ? "playing" : "reveal";
    const remainingMs =
      round.endedAt === null
        ? Math.max(0, round.startedAt + WORD_RACE_ROUND_MS - now)
        : Math.max(0, round.endedAt + WORD_RACE_REVEAL_MS - now);

    const other = seat === null ? null : otherSeat(seat);

    return {
      totalRounds: current.rounds.length,
      wins: [current.wins[0], current.wins[1]],
      round: {
        number: current.index + 1,
        scramble: round.scramble,
        hint: round.hint,
        length: round.word.length,
        phase,
        remainingMs,
        solvedBy: round.solvedBy,
        ...(revealed ? { word: round.word } : {}),
      },
      yourGuesses: seat === null ? [] : [...current.guesses[seat]],
      yourLockoutMs: seat === null ? 0 : Math.max(0, current.lockedUntil[seat] - now),
      opponentGuesses: other === null ? 0 : current.guesses[other].length,
      opponentLocked: other === null ? false : current.lockedUntil[other] > now,
      history: current.rounds
        // Finished rounds only, so future words cannot leak through this field.
        .map((entry, position) => ({ entry, position }))
        .filter(({ entry }) => entry.endedAt !== null)
        .map(({ entry, position }) => ({
          number: position + 1,
          word: entry.word,
          solvedBy: entry.solvedBy,
        })),
      finished,
    };
  },

  resign(state, seat, now) {
    return { ...cloneState(state), resigned: seat, resignedAt: now };
  },
});
