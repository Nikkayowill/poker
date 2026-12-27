import { MIN_DUEL_STAKE } from "@/lib/pvp/match-contract";
import type { PlayerProfile } from "@/lib/profile/types";

export type ArcadeGameId =
  | "daily-word-stack"
  | "connections"
  | "daily-sudoku"
  | "memory-match"
  | "minesweeper"
  | "nonogram"
  | "blockudoku"
  | "word-fill-in"
  | "sequence-recall"
  | "quick-math"
  | "pattern-predictor"
  | "trivia-blitz"
  | "lights-out"
  | "word-guess"
  | "chess-duel"
  | "checkers-duel"
  | "othello-duel"
  | "trivia-showdown"
  | "word-race"
  | "cribbage-table"
  | "liars-dice-duel"
  | "mancala-duel";

/** `duel` stakes Gold against another player; `wager` is solo, free to open, with the amount picked on its page. */
export type ArcadeGameKind = "duel" | "wager" | "puzzle";

/** `unlisted` is built and reachable by its link, just not advertised. */
export type ArcadeGameStatus = "coming-soon" | "live" | "retired" | "unlisted";

export interface ArcadeGame {
  id: ArcadeGameId;
  name: string;
  blurb: string;
  kind: ArcadeGameKind;
  /** What it takes to sit down. It must be an amount the game's own stake picker offers. */
  entryCost: number;
  status: ArcadeGameStatus;
  /** Null only while there is no page to open: a live row without a link renders a dead Play button. */
  href: string | null;
}

export interface ArcadeWallet {
  goldBalance: number;
  unlimitedGold: boolean;
}

export const ARCADE_GAMES: readonly ArcadeGame[] = [
  {
    id: "daily-word-stack",
    name: "Daily Word Stack",
    blurb: "Six guesses at the word everyone gets today",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/word-stack",
  },
  {
    id: "connections",
    name: "Connections",
    blurb: "Find the four groups hiding in sixteen words",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/connections",
  },
  {
    id: "daily-sudoku",
    name: "Sudoku",
    blurb: "Fill the grid, from easy up to expert",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/sudoku",
  },
  {
    id: "memory-match",
    name: "Memory Match",
    blurb: "Pair the whole board before your turns run out",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/memory",
  },
  {
    id: "minesweeper",
    name: "Minesweeper",
    blurb: "Clear the field, no guesswork on any board",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/minesweeper",
  },
  {
    id: "nonogram",
    name: "Nonogram",
    blurb: "Turn a grid of numbers into a picture",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/nonogram",
  },
  {
    id: "blockudoku",
    name: "Blockudoku",
    blurb: "Drop shapes, clear rows, columns and boxes",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/blockudoku",
  },
  {
    id: "word-fill-in",
    name: "Word Fill-In",
    blurb: "Place every word in the list, no clues given",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/word-fill-in",
  },
  {
    id: "sequence-recall",
    name: "Sequence Recall",
    blurb: "Watch a growing flash pattern, repeat it back exactly",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/sequence-recall",
  },
  {
    id: "quick-math",
    name: "Quick Math Sprint",
    blurb: "Sixty seconds, as many right answers as you can get",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/quick-math",
  },
  {
    id: "pattern-predictor",
    name: "Pattern Predictor",
    blurb: "A number sequence hides a rule -- spot it before it spots you",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/pattern-predictor",
  },
  {
    id: "trivia-blitz",
    name: "Trivia Blitz",
    blurb: "Rapid-fire true or false, forty-five seconds on the clock",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/trivia-blitz",
  },
  {
    id: "lights-out",
    name: "Lights Out",
    blurb: "Turn every light off in as few moves as you can",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/lights-out",
  },
  {
    id: "word-guess",
    name: "Word Guess",
    blurb: "Classic hangman -- guess the word before six misses",
    kind: "wager",
    entryCost: 0,
    status: "live",
    href: "/games/word-guess",
  },
  {
    id: "chess-duel",
    name: "Chess",
    blurb: "Checkmate them and take the pot",
    kind: "duel",
    entryCost: MIN_DUEL_STAKE,
    status: "live",
    href: "/games/chess",
  },
  {
    id: "checkers-duel",
    name: "Checkers",
    blurb: "Take their last piece to take the pot",
    kind: "duel",
    entryCost: MIN_DUEL_STAKE,
    status: "live",
    href: "/games/checkers",
  },
  {
    id: "othello-duel",
    name: "Othello",
    blurb: "Hold the most discs when the board runs out",
    kind: "duel",
    entryCost: MIN_DUEL_STAKE,
    status: "live",
    href: "/games/othello",
  },
  {
    id: "trivia-showdown",
    name: "Trivia Showdown",
    blurb: "First right answer takes the question",
    kind: "duel",
    entryCost: MIN_DUEL_STAKE,
    status: "live",
    href: "/games/trivia",
  },
  {
    id: "word-race",
    name: "Word Race",
    blurb: "Unscramble it before they do",
    kind: "duel",
    entryCost: MIN_DUEL_STAKE,
    status: "live",
    href: "/games/word-race",
  },
  {
    id: "cribbage-table",
    name: "Cribbage",
    blurb: "Peg to 121 at a table of three or four",
    kind: "duel",
    entryCost: MIN_DUEL_STAKE,
    status: "live",
    href: "/games/cribbage",
  },
  {
    id: "liars-dice-duel",
    name: "Liar's Dice",
    blurb: "Bid on the table, or call the bluff",
    kind: "duel",
    entryCost: MIN_DUEL_STAKE,
    status: "live",
    href: "/games/liars-dice",
  },
  {
    id: "mancala-duel",
    name: "Mancala",
    blurb: "Sow the board, fill your store to win",
    kind: "duel",
    entryCost: MIN_DUEL_STAKE,
    status: "live",
    href: "/games/mancala",
  },
];

export function toArcadeWallet(profile: PlayerProfile | null | undefined): ArcadeWallet {
  const balance = profile?.goldBalance;
  return {
    goldBalance: Number.isFinite(balance) ? Math.max(0, balance as number) : 0,
    unlimitedGold: profile?.unlimitedGold ?? false,
  };
}

export function arcadeBlockedReason(
  game: ArcadeGame,
  wallet: ArcadeWallet,
): "coming-soon" | "retired" | "insufficient-gold" | null {
  if (game.status === "retired") return "retired";
  if (game.status !== "live") return "coming-soon";
  if (!wallet.unlimitedGold && wallet.goldBalance < game.entryCost) return "insufficient-gold";
  return null;
}

export function arcadeFloorSummary(games: readonly ArcadeGame[]): { free: number; staked: number } {
  const live = games.filter((game) => game.status === "live");
  const staked = live.filter((game) => game.kind === "duel").length;
  return { free: live.length - staked, staked };
}

const PLAY_RAIL_COUNT = 10;

/** The first duel is featured; the rest of the rail mixes two solo games to every duel. */
export function playRailGames(
  games: readonly ArcadeGame[],
  limit: number = PLAY_RAIL_COUNT,
): { featuredDuel: ArcadeGame | null; cards: ArcadeGame[]; total: number } {
  const openable = games.filter((game) => game.status === "live" && game.href !== null);
  const solo = openable.filter((game) => game.kind !== "duel");
  const [featuredDuel = null, ...restDuels] = openable.filter((game) => game.kind === "duel");

  const cards: ArcadeGame[] = [];
  while (cards.length < limit && (solo.length > 0 || restDuels.length > 0)) {
    cards.push(...solo.splice(0, 2), ...restDuels.splice(0, 1));
  }
  return { featuredDuel, cards: cards.slice(0, limit), total: openable.length };
}
