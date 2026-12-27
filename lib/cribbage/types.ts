/** State round-trips through jsonb and structuredClone: no Map, Set or undefined. */

export type Suit = "S" | "H" | "D" | "C";

/** 1 = Ace, 11 = Jack, 12 = Queen, 13 = King. Cribbage never plays Ace high. */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface Card {
  rank: Rank;
  suit: Suit;
}

/** A seat at the table, 0..playerCount-1. Cribbage tables are 3 or 4 seats, never 2. */
export type CribbageSeat = number;

export function pointValue(rank: Rank): number {
  return Math.min(rank, 10);
}

export type CribbagePhase = "discard" | "pegging" | "done";

export interface ScoreEntry {
  label: string;
  points: number;
}

export interface CribbageHandEntry {
  subject: CribbageSeat | "crib";
  owner: CribbageSeat;
  cards: Card[];
  breakdown: ScoreEntry[];
  points: number;
  runningScoreAfter: number;
}

export interface CribbageHandSummary {
  handNumber: number;
  dealerSeat: CribbageSeat;
  starter: Card;
  heelsPoints: number;
  entries: CribbageHandEntry[];
}
