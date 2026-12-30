/** What the Lounge served since the player last looked. Read from the kitchen's stock, which only serving takes from. */

import { LOUNGE_MEALS, type LoungeStock } from "./lounge";
import { machineItemLabel } from "./machine-items";

const keyFor = (save: string) => `sa-lounge-stock:v1:${save}`;

export function servedSince(seen: LoungeStock, now: LoungeStock): string | null {
  const meals = LOUNGE_MEALS.flatMap((meal) => {
    const gone = (Number(seen[meal]) || 0) - (now[meal] ?? 0);
    return gone > 0 ? [machineItemLabel(meal, gone)] : [];
  });
  if (meals.length === 0) return null;
  return `Served since you last looked: ${meals.length > 1 ? `${meals.slice(0, -1).join(", ")} and ${meals[meals.length - 1]}` : meals[0]}.`;
}

export function readSeenStock(save: string): LoungeStock {
  try {
    const seen: unknown = JSON.parse(localStorage.getItem(keyFor(save)) ?? "{}");
    return seen !== null && typeof seen === "object" ? seen as LoungeStock : {};
  } catch {
    return {};
  }
}

export function writeSeenStock(save: string, stock: LoungeStock): void {
  try {
    localStorage.setItem(keyFor(save), JSON.stringify(stock));
  } catch {
    // Only the line about what was served is lost.
  }
}
