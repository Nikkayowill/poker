/** Crops and animals: what one cycle costs and brings in, at list prices. */
import { LIVES, stageOf, type KeptAnimal } from "@/lib/stackacres/bloodlines";
import { BARN_CAPACITY_BONUS } from "@/lib/stackacres/barn";
import {
  marketAnimalPrice,
  marketAnimalWeight,
  STACKACRES_BASE_CAP,
  STACKACRES_CATALOGUE,
  STACKACRES_FEED,
  STACKACRES_MARKET_ANIMALS,
  STACKACRES_MAX_EXTRA_CAP,
  type StackAcresCrop,
} from "@/lib/stackacres/catalogue";
import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import { effectiveGrowDays } from "@/lib/stackacres/crop-days";
import { shelfFeedOrder, requiresBedding } from "@/lib/stackacres/feeding";
import { GREENHOUSE_GROWTH_MULTIPLIER } from "@/lib/stackacres/greenhouse";
import { baseYieldQuantity, yieldItemOf } from "@/lib/stackacres/items";
import { RECIPE_CATALOGUE, type RecipeId } from "@/lib/stackacres/recipes";
import { outdoorDays, plantingWindow } from "@/lib/stackacres/regional";
import { handWaterExtra } from "@/lib/stackacres/water-can";
import { cropIds, type Prices } from "./prices";

const YEAR_DAYS = 56;

/** Average outdoor grow days over a whole farm year, planting on every day. */
export function averageOutdoorDays(crop: StackAcresCrop): number {
  const base = effectiveGrowDays(crop);
  let total = 0;
  for (let day = 0; day < YEAR_DAYS; day++) total += outdoorDays(crop, day, base);
  return total / YEAR_DAYS;
}

export interface CropRow {
  crop: StackAcresCrop;
  seed: number;
  sell: number;
  growDays: number;
  outdoorDaysAverage: number;
  greenhouseDays: number;
  needsWater: boolean;
  yieldSprinkled: number;
  yieldHandWatered: number;
  revenueHand: number;
  revenueSprinkled: number;
  profitHand: number;
  profitSprinkled: number;
  profitPerBedDayHand: number;
  profitPerBedDaySprinkled: number;
  wateringsPerCycle: number;
  roiPerCycle: number;
  plantingWindow: string;
  usedIn: RecipeId[];
}

export function cropRows(prices: Prices): CropRow[] {
  return cropIds.map((crop) => {
    const def = STACKACRES_CATALOGUE[crop];
    const growDays = effectiveGrowDays(crop);
    const base = baseYieldQuantity(crop);
    const water = def.needsWater;
    // One produce per hand-watering, up to the cap (lib/server/stackacres/watering.ts).
    const yieldHand = base + handWaterExtra(crop, growDays);
    const item = yieldItemOf(crop)!;
    const sell = prices[`sell.${item}`];
    const seed = prices[`seed.${crop}`];
    const days = averageOutdoorDays(crop);
    const profitHand = yieldHand * sell - seed;
    const profitSprinkled = base * sell - seed;
    return {
      crop, seed, sell, growDays,
      outdoorDaysAverage: days,
      greenhouseDays: effectiveGrowDays(crop, GREENHOUSE_GROWTH_MULTIPLIER),
      needsWater: water,
      yieldSprinkled: base,
      yieldHandWatered: yieldHand,
      revenueHand: yieldHand * sell,
      revenueSprinkled: base * sell,
      profitHand, profitSprinkled,
      profitPerBedDayHand: profitHand / days,
      profitPerBedDaySprinkled: profitSprinkled / days,
      wateringsPerCycle: water ? growDays : 0,
      roiPerCycle: seed > 0 ? profitSprinkled / seed : 0,
      plantingWindow: plantingWindow(crop),
      usedIn: (Object.keys(RECIPE_CATALOGUE) as RecipeId[]).filter((id) =>
        RECIPE_CATALOGUE[id].inputs.some((input) => input.item === item)),
    };
  });
}

/** Feeds needed to get one batch: one each time the hunger window runs out before the batch is ready. */
export function feedsPerCycle(durationMs: number, hungerMs: number | null, comfort = 1): number {
  if (hungerMs === null) return 0;
  return Math.floor(durationMs / (hungerMs * comfort));
}

const FEED_PER_SERVING = (prices: Prices) => prices["feed.feed_sack"] / STACKACRES_FEED.feed_sack.servings;

export interface AnimalRow {
  animal: "hen" | "pig" | "cattle" | "hog" | "steer";
  mode: "rent" | "own" | "market";
  label: string;
  entry: number;
  cycleMinutes: number;
  feeds: number;
  feedCost: number;
  strawNeeded: number;
  revenue: number;
  /** Profit of one cycle. For an owned animal the purchase price is not in it; see the payback. */
  profit: number;
  cyclesToPayBack: number | null;
  cyclesPerRealDay: (sessions: number, sessionMinutes?: number) => number;
  note: string;
}

/**
 * Batches one animal can finish in a real day. An animal only moves on while it is fed, so each session carries it
 * forward by the time played plus one hunger window, and a batch still needs a visit to collect it. A batch
 * shorter than the session can be repeated within it.
 */
export function cyclesPerDay(cycleMs: number, hungerMs: number | null, sessions: number, sessionMinutes = 15): number {
  const session = sessionMinutes * 60_000;
  if (session >= cycleMs) return sessions * Math.floor(session / cycleMs);
  const carried = hungerMs === null ? cycleMs : Math.min(cycleMs, session + hungerMs);
  return Math.min(sessions * (carried / cycleMs), 86_400_000 / cycleMs);
}

export function animalRows(prices: Prices, comfort = 1): AnimalRow[] {
  const rows: AnimalRow[] = [];
  for (const animal of ["hen", "pig", "cattle"] as const) {
    const def = STACKACRES_CATALOGUE[animal];
    const item = yieldItemOf(animal)!;
    const feeds = feedsPerCycle(def.durationMs, def.hungerMs, comfort);
    const feedCost = feeds * FEED_PER_SERVING(prices);
    const units = baseYieldQuantity(animal);
    const revenue = units * prices[`sell.${item}`];
    const name = { hen: "Hen", pig: "Sheep", cattle: "Cow" }[animal];
    for (const mode of ["rent", "own"] as const) {
      const entry = mode === "rent" ? prices[`seed.${animal}`] : prices[`own.${animal}`];
      const profit = revenue - feedCost - (mode === "rent" ? entry : 0);
      rows.push({
        animal, mode,
        label: `${name} (${mode === "rent" ? "one batch, rented" : "owned"})`,
        entry,
        cycleMinutes: def.durationMs / 60_000,
        feeds,
        feedCost,
        strawNeeded: requiresBedding(animal) ? feeds : 0,
        revenue,
        profit,
        cyclesToPayBack: mode === "own" && profit > 0 ? Math.ceil(entry / profit) : null,
        cyclesPerRealDay: (sessions, minutes) => cyclesPerDay(def.durationMs, def.hungerMs, sessions, minutes),
        note: mode === "own" ? "Care streak adds up to 2 a batch; not included." : "Gone after one batch.",
      });
    }
  }
  for (const animal of ["hog", "steer"] as const) {
    const def = STACKACRES_CATALOGUE[animal];
    const market = STACKACRES_MARKET_ANIMALS[animal];
    const feeds = feedsPerCycle(def.durationMs, def.hungerMs, comfort);
    // Each feed of a fattening food adds one weight, up to the cap. The food is the grown item, at its sale value.
    const fattening = Math.min(feeds, market.maxFeedWeight);
    const food = market.fattensOn[0];
    const feedCost = feeds * prices[`sell.${food}`];
    const revenue = marketAnimalPrice(animal, marketAnimalWeight(animal, market.baseWeight, fattening));
    const entry = prices[`seed.${animal}`];
    rows.push({
      animal, mode: "market",
      label: animal === "hog" ? "Hog (bought, sold by weight)" : "Steer (bought, sold by weight)",
      entry,
      cycleMinutes: def.durationMs / 60_000,
      feeds,
      feedCost,
      strawNeeded: 0,
      revenue,
      profit: revenue - entry - feedCost,
      cyclesToPayBack: null,
      cyclesPerRealDay: (sessions, minutes) => cyclesPerDay(def.durationMs, def.hungerMs, sessions, minutes),
      note: `Feed is ${food.replace("_", " ")} at its sale value (${shelfFeedOrder(animal).join(" or ")}).`,
    });
  }
  return rows;
}

export interface LifetimeRow {
  animal: KeptAnimal;
  label: string;
  price: number;
  routine: string;
  /** Real days before it retires. */
  realDays: number;
  batches: number;
  /** Gold over its whole life, after feed and its price. */
  net: number;
}

/** Where a bought animal is in its working life, by the batches it has given. */
export function stageAfter(kind: KeptAnimal, batches: number) {
  return stageOf({ stock: kind, bornOn: 0, traits: { giving: 0, hardy: 0, gentle: 0 }, batches }, LIVES[kind].growDays);
}

/** What one bought animal makes before it retires. The Gold is the same for everybody; only how long it takes differs. */
export function lifetimeOf(row: AnimalRow, sessions: number, minutesPerDay: number) {
  const kind = row.animal as KeptAnimal;
  const { batches } = LIVES[kind];
  const old = Array.from({ length: batches }, (_, given) => given).filter((given) => stageAfter(kind, given) === "old").length;
  return {
    realDays: batches / row.cyclesPerRealDay(sessions, minutesPerDay / sessions),
    batches,
    net: batches * row.profit - (old * row.revenue) / baseYieldQuantity(kind) - row.entry,
  };
}

const ROUTINES = [
  { label: "2 visits of 15 minutes", sessions: 2, minutes: 30 },
  { label: "4 visits of 15 minutes", sessions: 4, minutes: 60 },
  { label: "4 visits of 30 minutes", sessions: 4, minutes: 120 },
  { label: "1 visit of 2 hours", sessions: 1, minutes: 120 },
] as const;

export function lifetimeRows(prices: Prices): LifetimeRow[] {
  return animalRows(prices).filter((row) => row.mode === "own").flatMap((row) => ROUTINES.map(({ label, sessions, minutes }) => ({
    animal: row.animal as KeptAnimal,
    label: row.label.replace(" (owned)", ""),
    price: row.entry,
    routine: label,
    ...lifetimeOf(row, sessions, minutes),
  })));
}

export function herdCap(hasBarn: boolean): number {
  return STACKACRES_BASE_CAP + STACKACRES_MAX_EXTRA_CAP + (hasBarn ? BARN_CAPACITY_BONUS : 0);
}

export const farmDayMinutes = STACKACRES_DAY_MS / 60_000;
