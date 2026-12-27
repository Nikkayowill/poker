import type { Card, Winner } from "./types";

const SEPARATOR = " ";

export function cardKey(card: Card): string {
  return `${card.rank}of${card.suit}`;
}

export function winningCardKeys(winners: Winner[]): string | null {
  const keys = new Set<string>();
  winners.forEach((winner) => {
    winner.bestFive?.forEach((card) => keys.add(cardKey(card)));
  });
  if (keys.size === 0) return null;
  return [...keys].sort().join(SEPARATOR);
}

export function isWinningCard(keys: string | null, card: Card | null | undefined): boolean {
  if (!keys || !card) return false;
  return keys.split(SEPARATOR).includes(cardKey(card));
}
