/**
 * StackAcres's economy: what you can own, what it costs, and how many you can run. Seed cost and yield are
 * snapshotted onto the unit row at stocking and never re-read here at collection, so a retune must not change what
 * an already-stocked unit returns.
 */

import { STACKACRES_DAY_MS } from "./clock";
import type { MaterialCost } from "./machine-items";
import type { StackAcresShopLock } from "./shop-locks";

export const STACKACRES_CROPS = [
  "lettuce",
  "spinach",
  "radish",
  "onion",
  "carrot",
  "potato",
  "cabbage",
  "broccoli",
  "pepper",
  "bell_pepper",
  "celery",
  "green_bean",
  "tomato",
  "corn",
  "eggplant",
  "wheat",
] as const;
export const STACKACRES_LIVESTOCK = ["hen", "pig", "cattle", "hog", "steer"] as const;

export const STACKACRES_MARKET_LIVESTOCK = ["hog", "steer"] as const;

export type StackAcresCrop = (typeof STACKACRES_CROPS)[number];
export type StackAcresLivestock = (typeof STACKACRES_LIVESTOCK)[number];
export type StackAcresMarketLivestock = (typeof STACKACRES_MARKET_LIVESTOCK)[number];
export type StackAcresStock = StackAcresCrop | StackAcresLivestock;

export const STACKACRES_STOCK: readonly StackAcresStock[] = [
  ...STACKACRES_CROPS,
  ...STACKACRES_LIVESTOCK,
];

export function isStackAcresStock(value: string): value is StackAcresStock {
  return (STACKACRES_STOCK as readonly string[]).includes(value);
}

export function isLivestock(stock: StackAcresStock): stock is StackAcresLivestock {
  return (STACKACRES_LIVESTOCK as readonly string[]).includes(stock);
}

export function isMarketLivestock(stock: StackAcresStock): stock is StackAcresMarketLivestock {
  return (STACKACRES_MARKET_LIVESTOCK as readonly string[]).includes(stock);
}

export function isStackAcresCrop(value: string): value is StackAcresCrop {
  return (STACKACRES_CROPS as readonly string[]).includes(value);
}

export function cropPurpose(crop: StackAcresCrop): string | null {
  switch (crop) {
    case "carrot":
      return "Fast money crop. Keep it watered while it grows.";
    case "potato":
      return "Bulk crop for Pierre's Stew Pot.";
    case "radish":
      return "Save it for gifts or fishing bait.";
    case "wheat":
      return "No watering needed. Feed hens or mill it into Flour.";
    default:
      return null;
  }
}

export type SeedStock = Partial<Record<StackAcresCrop, number>>;

export const STACKACRES_SEED_BAGS_PER_PURCHASE = 20;

interface StackAcresStockDef {
  label: string;
  seedCost: number;
  durationMs: number;
  hungerMs: number | null;
  needsWater: boolean;
  growDays: number | null;
  /**
   * A `spoils` unit still hungry at its own `readyAt` voids that cycle and starts a fresh one; see
   * `effectiveStackAcresCycle` in ./units.ts.
   */
  spoils: boolean;
  muckFee: number;
  /** False for tier 1: its seed is 1 Gold, so the market multiple would sell a permanent plot for 50 Gold. */
  ownableOutright: boolean;
}

const CARROT = { seedCost: 1, durationMs: 2 * STACKACRES_DAY_MS, growDays: 2, hungerMs: null, needsWater: true, spoils: false, muckFee: 2, ownableOutright: false } as const;
const TIER1 = { seedCost: 1, durationMs: 2 * STACKACRES_DAY_MS, growDays: 2, hungerMs: null, needsWater: true, spoils: false, muckFee: 2, ownableOutright: false } as const;
const POTATO = { seedCost: 1, durationMs: 3 * STACKACRES_DAY_MS, growDays: 3, hungerMs: null, needsWater: true, spoils: false, muckFee: 2, ownableOutright: false } as const;
const RADISH = { seedCost: 2, durationMs: 1 * STACKACRES_DAY_MS, growDays: 1, hungerMs: null, needsWater: true, spoils: false, muckFee: 2, ownableOutright: false } as const;
const TIER2 = { seedCost: 55, durationMs: 6 * STACKACRES_DAY_MS, growDays: 6, hungerMs: null, needsWater: true, spoils: false, muckFee: 90, ownableOutright: true } as const;
const WHEAT = { seedCost: 3, durationMs: 4 * STACKACRES_DAY_MS, growDays: 4, hungerMs: null, needsWater: false, spoils: false, muckFee: 26, ownableOutright: false } as const;
const TIER3 = { seedCost: 120, durationMs: 8 * STACKACRES_DAY_MS, growDays: 8, hungerMs: null, needsWater: true, spoils: false, muckFee: 200, ownableOutright: true } as const;

/** Seed cost, time and hunger. */
export const STACKACRES_CATALOGUE: Readonly<Record<StackAcresStock, StackAcresStockDef>> = {
  lettuce: { label: "Lettuce", ...TIER1 },
  spinach: { label: "Spinach", ...TIER1 },
  radish: { label: "Radish", ...RADISH },
  onion: { label: "Onion", ...TIER1, durationMs: 3 * STACKACRES_DAY_MS, growDays: 3 },
  carrot: { label: "Carrot", ...CARROT },
  potato: { label: "Potato", ...POTATO },
  cabbage: { label: "Cabbage", ...TIER1, durationMs: 3 * STACKACRES_DAY_MS, growDays: 3 },

  broccoli: { label: "Broccoli", ...TIER2 },
  pepper: { label: "Hot Pepper", ...TIER2 },
  bell_pepper: { label: "Bell Pepper", ...TIER2 },
  celery: { label: "Celery", ...TIER2 },
  green_bean: { label: "Green Bean", ...TIER2 },
  tomato: { label: "Tomato", ...TIER2 },

  corn: { label: "Corn", ...TIER3, durationMs: 7 * STACKACRES_DAY_MS, growDays: 7, seedCost: 75, muckFee: 150 },
  eggplant: { label: "Eggplant", ...TIER3 },
  wheat: { label: "Wheat", ...WHEAT },

  hen: {
    label: "Hen",
    seedCost: 25,
    durationMs: 15 * 60 * 1000,
    hungerMs: 8 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: true,
    muckFee: 26,
    ownableOutright: true,
  },
  pig: {
    // The `pig` id is the stored value on every plot row, so it stays.
    label: "Sheep",
    seedCost: 170,
    durationMs: 4 * 60 * 60 * 1000,
    hungerMs: 2 * 60 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: false,
    muckFee: 140,
    ownableOutright: true,
  },
  cattle: {
    label: "Cow",
    seedCost: 670,
    durationMs: 24 * 60 * 60 * 1000,
    hungerMs: 8 * 60 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: false,
    muckFee: 580,
    ownableOutright: true,
  },
  hog: {
    label: "Hog",
    seedCost: 250,
    durationMs: 2 * 60 * 60 * 1000,
    hungerMs: 30 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: false,
    muckFee: 700,
    ownableOutright: false,
  },
  steer: {
    label: "Steer",
    seedCost: 1_000,
    durationMs: 12 * 60 * 60 * 1000,
    hungerMs: 3 * 60 * 60 * 1000,
    needsWater: false,
    growDays: null,
    spoils: false,
    muckFee: 3_200,
    ownableOutright: false,
  },
};

/** "1 hen", "3 hens", "3 sheep": the plain word for a number of them. */
export function stackacresStockNoun(stock: StackAcresStock, count: number): string {
  const one = STACKACRES_CATALOGUE[stock].label.toLowerCase();
  return count === 1 || stock === "pig" || !isLivestock(stock) ? one : `${one}s`;
}

/** What to say when rented animals leave with their batch, or null when none did. */
export function rentalsReturnedLine(stocks: readonly StackAcresStock[]): string | null {
  if (stocks.length === 0) return null;
  const same = stocks.every((stock) => stock === stocks[0]);
  const who = same ? stackacresStockNoun(stocks[0], stocks.length) : "animals";
  return `Your rented ${who} went back to Ray`;
}

interface StackAcresMarketAnimalDef {
  feederLabel: string;
  baseWeight: number;
  maxFeedWeight: number;
  pricePerWeight: number;
  fattensOn: readonly ("corn" | "cattle_feed")[];
}

export const STACKACRES_MARKET_ANIMALS: Readonly<Record<StackAcresMarketLivestock, StackAcresMarketAnimalDef>> = {
  hog: { feederLabel: "Feeder Pig", baseWeight: 6, maxFeedWeight: 4, pricePerWeight: 100, fattensOn: ["corn", "cattle_feed"] },
  steer: { feederLabel: "Calf", baseWeight: 13, maxFeedWeight: 4, pricePerWeight: 200, fattensOn: ["cattle_feed"] },
};

export function marketAnimalWeight(stock: StackAcresMarketLivestock, yieldQuantity: number, feedBonus: number): number {
  const def = STACKACRES_MARKET_ANIMALS[stock];
  return yieldQuantity + Math.max(0, Math.min(def.maxFeedWeight, feedBonus));
}

export function marketAnimalPrice(stock: StackAcresMarketLivestock, weight: number): number {
  return weight * STACKACRES_MARKET_ANIMALS[stock].pricePerWeight;
}

interface StackAcresFeedDef extends StackAcresShopLock {
  label: string;
  cost: number;
  servings: number;
}

export const STACKACRES_FEED: Readonly<Record<string, StackAcresFeedDef>> = {
  feed_sack: { label: "Feed Sack", cost: 96, servings: 6 },
  bulk_shipment: {
    label: "Bulk Shipment",
    cost: 280,
    servings: 20,
    requiredQuestFlag: "cleared_wallow",
  },
};

export const STACKACRES_FEED_IDS = Object.keys(STACKACRES_FEED);

export const STACKACRES_FEED_SHIPMENTS_PER_PURCHASE = 20;

export const STACKACRES_BASE_CAP = 3;

export const STACKACRES_MAX_EXTRA_CAP = 3;

export function capFor(extraSlots: number): number {
  return STACKACRES_BASE_CAP + Math.max(0, Math.min(STACKACRES_MAX_EXTRA_CAP, extraSlots));
}

/** Rolled once on the server inside the guarded settlement write and stored, so a refetch cannot re-roll it. */
// Off since the 2026-10-02 economy rebase: a random cleanup bill on a harvest is not how a farm of that era lost
// money.
export const STACKACRES_MUCK_CHANCE = 0;

/** Lives here because market.ts reads this module and the reverse would be a cycle. */
const STACKACRES_CAPACITY_PRICE: Readonly<Record<StackAcresLivestock, number>> = {
  hen: 2_000,
  pig: 15_000,
  cattle: 40_000,
  hog: 8_000,
  steer: 25_000,
};

export function stackacresCapacityPrice(stock: StackAcresLivestock): number {
  return STACKACRES_CAPACITY_PRICE[stock];
}

const STACKACRES_CAPACITY_MATERIALS: Readonly<Record<StackAcresLivestock, readonly MaterialCost[]>> = {
  hen: [{ item: "wood", quantity: 5 }],
  pig: [{ item: "wood", quantity: 10 }],
  cattle: [{ item: "wood", quantity: 15 }],
  hog: [{ item: "wood", quantity: 8 }],
  steer: [{ item: "wood", quantity: 12 }],
};

export function stackacresCapacityMaterials(stock: StackAcresLivestock): readonly MaterialCost[] {
  return STACKACRES_CAPACITY_MATERIALS[stock];
}
