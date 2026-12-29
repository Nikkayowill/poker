/**
 * Every duel on offer, by storage key. Resolving through this map is what stops a request naming an engine that is
 * not offered.
 */

import type { AnyDuelGame } from "./match-contract";
import { CHESS_DUEL } from "./chess";
import { CHECKERS_DUEL } from "./checkers";
import { OTHELLO_DUEL } from "./othello";
import { LIARS_DICE_DUEL } from "./liars-dice";
import { MANCALA_DUEL } from "./mancala";
import { TRIVIA_DUEL } from "./trivia";
import { WORD_RACE_DUEL } from "./word-race";

export const DUEL_GAMES: Readonly<Record<string, AnyDuelGame>> = {
  chess: CHESS_DUEL,
  checkers: CHECKERS_DUEL,
  othello: OTHELLO_DUEL,
  "liars-dice": LIARS_DICE_DUEL,
  mancala: MANCALA_DUEL,
  trivia: TRIVIA_DUEL,
  "word-race": WORD_RACE_DUEL,
};

export function isDuelGameId(value: unknown): value is string {
  return typeof value === "string" && Object.hasOwn(DUEL_GAMES, value);
}

export function duelGame(id: string): AnyDuelGame | null {
  return isDuelGameId(id) ? DUEL_GAMES[id] : null;
}
