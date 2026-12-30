/** What a business sold since the player last looked. Read from its stock, which only selling takes from. */

import type { GroceryView } from "./grocery";
import { isMachineItem, machineItemLabel, type MachineItemId } from "./machine-items";

export type Stock = Partial<Record<MachineItemId, number>>;

const KEYS = { lounge: "sa-lounge-stock:v1:", market: "sa-market-stock:v1:" } as const;
export type Shelf = keyof typeof KEYS;

/** Kinds named before the rest are only counted. */
const NAMED = 4;

export function goneSince(seen: Stock, now: Stock): string | null {
  const gone = Object.keys(seen).filter(isMachineItem)
    .map((item) => ({ item, count: (Number(seen[item]) || 0) - (now[item] ?? 0) }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);
  if (gone.length === 0) return null;
  const named = gone.slice(0, NAMED).map(({ item, count }) => machineItemLabel(item, count));
  const rest = gone.slice(NAMED).reduce((sum, { count }) => sum + count, 0);
  if (rest > 0) named.push(`${rest.toLocaleString("en-US")} other goods`);
  return named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}` : named[0];
}

/**
 * The Market's stock as the next look should compare it: orders already paid for are counted as they arrive. A crop
 * on automatic reorder counts as endless, so it is never said to have sold: nobody saw how much came in.
 */
export function marketSeen({ stock, supply }: Pick<GroceryView, "stock" | "supply">): Stock {
  const seen: Stock = { ...stock };
  for (const { crop, quantity } of supply?.pending ?? []) seen[crop] = (seen[crop] ?? 0) + quantity;
  for (const { crop } of supply?.automatic ?? []) seen[crop] = Infinity;
  return seen;
}

export function readSeenStock(shelf: Shelf, save: string): Stock {
  try {
    const seen: unknown = JSON.parse(localStorage.getItem(KEYS[shelf] + save) ?? "{}");
    return seen !== null && typeof seen === "object" ? seen as Stock : {};
  } catch {
    return {};
  }
}

export function writeSeenStock(shelf: Shelf, save: string, stock: Stock): void {
  try {
    localStorage.setItem(KEYS[shelf] + save, JSON.stringify(stock));
  } catch {
    // Only the line about what was sold is lost.
  }
}
