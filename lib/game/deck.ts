/** The 52-card deck shared by every game. The shuffle takes its randomness as an argument. */

import type { Card, Rank, Suit } from "./types";

export const SUITS: readonly Suit[] = ["clubs", "diamonds", "hearts", "spades"];
export const RANKS: readonly Rank[] = [
  "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A",
];

/** Every card exactly once, in a fixed order. Never deal from this directly; copy it. */
export const DECK_TEMPLATE: readonly Card[] = SUITS.flatMap(
  (suit) => RANKS.map((rank) => ({ rank, suit })),
);

export type RandomInt = (maxExclusive: number) => number;

/** A fresh, shuffled 52-card deck. Cards are copies, so a caller can never mutate the template. */
export function makeDeck(randomInt: RandomInt): Card[] {
  return makeShoe(1, randomInt);
}

export function makeShoe(decks: number, randomInt: RandomInt): Card[] {
  if (!Number.isInteger(decks) || decks < 1) throw new Error("A shoe needs at least one deck.");
  const shoe: Card[] = [];
  for (let pack = 0; pack < decks; pack += 1) {
    for (const card of DECK_TEMPLATE) shoe.push({ ...card });
  }
  for (let index = shoe.length - 1; index > 0; index -= 1) {
    const swapWith = randomInt(index + 1);
    [shoe[index], shoe[swapWith]] = [shoe[swapWith], shoe[index]];
  }
  return shoe;
}
