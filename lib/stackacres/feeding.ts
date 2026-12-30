/** Where one animal's serving comes from. */

import { hungerWindowMs } from "./barn";
import { STACKACRES_CATALOGUE, STACKACRES_MARKET_ANIMALS, isMarketLivestock, type StackAcresStock } from "./catalogue";
import type { StackAcresInventory } from "./inventory";

export const HEN_FEED_ORDER = ["spinach", "wheat", "lettuce", "cabbage"] as const;

export const CATTLE_FEED_ORDER = ["cattle_feed"] as const;

const HOG_FEED_ORDER = ["corn", "cattle_feed"] as const;

const STEER_FEED_ORDER = ["cattle_feed"] as const;

export function requiresBedding(stock: StackAcresStock): boolean {
  return stock === "pig" || stock === "cattle";
}

export const STRAW_SHORT = "Straw goes with the feed, and you have none. Harvest Wheat to get some.";

export const FEED_SHORT = "You have no feed. The General Store sells it.";

/** Meals an animal eats while one batch grows. Its clock stops while it is hungry, so being late adds none. */
export function mealsToGrow(stock: StackAcresStock, comfort = 1): number {
  const window = hungerWindowMs(stock, comfort);
  return window === null ? 0 : Math.floor(STACKACRES_CATALOGUE[stock].durationMs / window);
}

/** How often it eats and what, for the shop to say before anyone pays. */
export function mealsLine(stock: StackAcresStock, straw: number, comfort = 1): string | null {
  const window = hungerWindowMs(stock, comfort);
  if (window === null) return null;
  const minutes = window / 60_000;
  const often = `Eats 1 feed${requiresBedding(stock) ? " and 1 Straw" : ""} every ${minutes < 60 ? `${minutes} real minutes` : `${minutes / 60} real hours`}, and stops while it's hungry.`;
  return requiresBedding(stock) && straw < 1 ? `${often} Harvest Wheat to get Straw.` : often;
}

type HenFeedItem = (typeof HEN_FEED_ORDER)[number];
type CattleFeedItem = (typeof CATTLE_FEED_ORDER)[number];
type HogFeedItem = (typeof HOG_FEED_ORDER)[number];
export type ShelfFeedItem = HenFeedItem | CattleFeedItem | HogFeedItem;

export type ServingSource = ShelfFeedItem | "feed";

export const SHELF_FEED_ITEMS: readonly ShelfFeedItem[] = [...HEN_FEED_ORDER, ...CATTLE_FEED_ORDER, "corn"];

export const SHELF_FEED_ORDERS = {
  hen: { order: HEN_FEED_ORDER, noun: "Hen" },
  cattle: { order: CATTLE_FEED_ORDER, noun: "Cattle" },
  hog: { order: HOG_FEED_ORDER, noun: "Hog" },
  steer: { order: STEER_FEED_ORDER, noun: "Steer" },
} as const satisfies Partial<Record<StackAcresStock, { order: readonly ShelfFeedItem[]; noun: string }>>;

type ShelfFedStock = keyof typeof SHELF_FEED_ORDERS;

const HEN_FEED_BONUS_EGGS: Readonly<Record<HenFeedItem, number>> = {
  spinach: 1,
  wheat: 0,
  lettuce: 0,
  cabbage: 0,
};

export function isHenFeedItem(item: string): item is HenFeedItem {
  return (HEN_FEED_ORDER as readonly string[]).includes(item);
}

function isShelfFedStock(stock: StackAcresStock): stock is ShelfFedStock {
  return stock in SHELF_FEED_ORDERS;
}

export function shelfFeedOrder(stock: StackAcresStock): readonly ShelfFeedItem[] {
  return isShelfFedStock(stock) ? SHELF_FEED_ORDERS[stock].order : [];
}

const HEN_FEED_AFTER_SACK: readonly ShelfFeedItem[] = ["wheat", "lettuce", "cabbage"];

export function servingOrder(stock: StackAcresStock): readonly ServingSource[] {
  const shelf = shelfFeedOrder(stock);
  const after = shelf.filter((item) => HEN_FEED_AFTER_SACK.includes(item));
  return [...shelf.filter((item) => !after.includes(item)), "feed", ...after];
}

export function servingBonusEggs(source: ServingSource): number {
  return isHenFeedItem(source) ? HEN_FEED_BONUS_EGGS[source] : 0;
}

export function servingBonusWeight(stock: StackAcresStock, source: ServingSource): number {
  if (!isMarketLivestock(stock) || source === "feed") return 0;
  return (STACKACRES_MARKET_ANIMALS[stock].fattensOn as readonly string[]).includes(source) ? 1 : 0;
}

/**
 * What one serving adds to this animal's current batch (`feed_bonus`): extra eggs for a hen, extra weight for a
 * hog or steer, never past the market animal's cap.
 */
export function servingBonus(stock: StackAcresStock, source: ServingSource, currentBonus: number): number {
  if (isMarketLivestock(stock)) {
    const room = Math.max(0, STACKACRES_MARKET_ANIMALS[stock].maxFeedWeight - Math.max(0, currentBonus));
    return Math.min(room, servingBonusWeight(stock, source));
  }
  return servingBonusEggs(source);
}

export function shelfFeedFor(stock: StackAcresStock, inventory: StackAcresInventory): number {
  return shelfFeedOrder(stock).reduce((total, item) => total + Math.max(0, inventory[item] ?? 0), 0);
}

export function feedingToast(sources: readonly ServingSource[]): string | null {
  const bonusSources = HEN_FEED_ORDER.filter((item) => HEN_FEED_BONUS_EGGS[item] > 0 && sources.includes(item));
  const eggs = sources.reduce((total, source) => total + servingBonusEggs(source), 0);
  if (eggs === 0) return null;
  return `Fed ${bonusSources.join(" and ")}: +${eggs} egg${eggs === 1 ? "" : "s"}!`;
}

export interface ServingPlan {
  fed: number;
  sources: ServingSource[];
  shelfUsed: Partial<Record<ShelfFeedItem, number>>;
  feedUsed: number;
  beddingUsed: number;
}

export function shelfFeedLeft(inventory: StackAcresInventory): Record<ShelfFeedItem, number> {
  const left = {} as Record<ShelfFeedItem, number>;
  for (const item of SHELF_FEED_ITEMS) left[item] = Math.max(0, inventory[item] ?? 0);
  return left;
}

export function planServings(
  stocks: readonly StackAcresStock[],
  inventory: StackAcresInventory,
  feed: number,
): ServingPlan {
  const left = shelfFeedLeft(inventory);
  let feedLeft = Math.max(0, feed);
  let beddingLeft = Math.max(0, inventory.straw ?? 0);
  const sources: ServingSource[] = [];
  const shelfUsed: Partial<Record<ShelfFeedItem, number>> = {};
  for (const stock of stocks) {
    const needsBedding = requiresBedding(stock);
    if (needsBedding && beddingLeft === 0) break;
    const source = servingOrder(stock).find((item) => (item === "feed" ? feedLeft > 0 : left[item] > 0));
    if (source === undefined) break;
    if (source === "feed") {
      feedLeft -= 1;
    } else {
      left[source] -= 1;
      shelfUsed[source] = (shelfUsed[source] ?? 0) + 1;
    }
    sources.push(source);
    if (needsBedding) beddingLeft -= 1;
  }
  return {
    fed: sources.length,
    sources,
    shelfUsed,
    feedUsed: Math.max(0, feed) - feedLeft,
    beddingUsed: Math.max(0, inventory.straw ?? 0) - beddingLeft,
  };
}
