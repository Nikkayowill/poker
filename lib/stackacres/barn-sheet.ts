import { animalRoom } from "./barn";
import { KIND_WORDS, isKeptAnimal } from "./bloodlines";
import { STACKACRES_CATALOGUE, STACKACRES_LIVESTOCK, isMarketLivestock, type StackAcresStock } from "./catalogue";
import { planServings, requiresBedding, shelfFeedFor } from "./feeding";
import type { StackAcresInventory } from "./inventory";

/** What the barn sheet says about the stores and the pens. */

/** "Hens 2 of 3": how full each pen is, for the kinds that live here. */
export function penLines(
  units: readonly { stock: StackAcresStock }[],
  capacity: Partial<Record<StackAcresStock, number>>,
  hasBarn: boolean,
): string[] {
  return STACKACRES_LIVESTOCK.flatMap((stock) => {
    const here = units.filter((unit) => unit.stock === stock).length;
    if (here === 0) return [];
    const many = isKeptAnimal(stock) ? KIND_WORDS[stock].many : `${STACKACRES_CATALOGUE[stock].label}s`;
    return [`${many} ${here} of ${animalRoom(capacity[stock] ?? 0, hasBarn)}`];
  });
}

/** Why a hungry one can't be fed from what is in the stores, or null when it can. */
export function cantFeedLine(stock: StackAcresStock, inventory: StackAcresInventory, feed: number): string | null {
  if (planServings([stock], inventory, feed).fed > 0) return null;
  return requiresBedding(stock) && (inventory.straw ?? 0) < 1 ? "No straw. Harvest Wheat." : "Out of feed. Iris sells it at the general store.";
}

/** Said while the only thing in the stores for a hog or steer is Feed Sack feed, which fills it but adds no weight. */
export function plainFeedLine(stock: StackAcresStock, inventory: StackAcresInventory, feed: number): string | null {
  if (!isMarketLivestock(stock) || feed < 1 || shelfFeedFor(stock, inventory) > 0) return null;
  return `You only have plain feed, which adds no weight. ${stock === "hog" ? "Grow Corn, or grind it into Cattle Feed" : "Grind Corn into Cattle Feed"} first.`;
}
