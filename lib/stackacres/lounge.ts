/**
 * The Lantern Lounge: a bar that restores energy on the spot, and a business a player can buy.
 *
 * The bar sells a snack and the energy lands straight away. Nothing is added to the pack, so a snack can never
 * be resold to the general store for more than it cost.
 *
 * Owning the Lounge lets a player stock cooked meals in its kitchen. The kitchen serves from that stock while
 * the player is away and the takings wait in the till.
 *
 * WHERE GOLD ENTERS: the till, emptied at the bar. WHERE IT LEAVES: the price of the Lounge, and each snack at
 * the bar. Nothing ticks. The till is worked out from the time since it was last settled, the way the grocery's
 * is (./grocery-economy.ts), and it holds a day of takings.
 */

import { FOOD_ENERGY, type FoodItem } from "./energy";
import { machineItemSellPrice, type MachineItemId } from "./machine-items";

/* ------------------------------------------------------------------ */
/* The bar                                                             */
/* ------------------------------------------------------------------ */

export const LOUNGE_SNACK_ITEMS = ["bread", "stew", "cake"] as const satisfies readonly FoodItem[];
export type LoungeSnack = (typeof LOUNGE_SNACK_ITEMS)[number];

export const LOUNGE_SNACKS: Readonly<Record<LoungeSnack, { label: string; price: number }>> = {
  bread: { label: "Warm bread", price: 8 },
  stew: { label: "Barkeep's stew", price: 18 },
  cake: { label: "Honey cake", price: 24 },
};

export function isLoungeSnack(value: string): value is LoungeSnack {
  return (LOUNGE_SNACK_ITEMS as readonly string[]).includes(value);
}

export function loungeSnackEnergy(item: LoungeSnack): number {
  return FOOD_ENERGY[item];
}

export const LOUNGE_FULL_OF_ENERGY = "You're full of energy already.";

/* ------------------------------------------------------------------ */
/* The business                                                        */
/* ------------------------------------------------------------------ */

/** What Marlowe sells the Lounge for, in Gold. */
export const LOUNGE_PRICE = 40_000;

/** Cooked meals the kitchen will take, in the order it serves them. */
export const LOUNGE_MEALS = ["bread", "meat_pie", "venison_stew", "cake"] as const satisfies readonly MachineItemId[];
export type LoungeMeal = (typeof LOUNGE_MEALS)[number];

export function isLoungeMeal(value: string): value is LoungeMeal {
  return (LOUNGE_MEALS as readonly string[]).includes(value);
}

export const LOUNGE_ECONOMY = {
  /** Meals the kitchen serves an hour while it has stock. */
  servesPerHour: 2,
  /** A meal sells for this much more than the general store pays for it. */
  markup: 1.25,
  /** The till holds this many hours of takings. */
  tillHoldsHours: 24,
} as const;

/** What the kitchen takes for one serving of `item`, in Gold. */
export function loungeMealPrice(item: LoungeMeal): number {
  return Math.floor(machineItemSellPrice(item) * LOUNGE_ECONOMY.markup);
}

export type LoungeStock = Partial<Record<LoungeMeal, number>>;

export interface LoungeTill {
  /** Gold taken since the till was last emptied, as of `since`. */
  takings: number;
  /** When the takings were last worked out (ISO). */
  since: string;
  /** Start of the till's current serving window (ISO). While it has no takings, stock starts the window. */
  openedAt: string;
}

export interface LoungeState {
  stock: LoungeStock;
  till: LoungeTill;
  /** Everything ever collected from the till, in Gold. */
  collected: number;
  version: number;
}

export function freshLoungeTill(now: Date): LoungeTill {
  return { takings: 0, since: now.toISOString(), openedAt: now.toISOString() };
}

export function newLoungeState(now: Date): Omit<LoungeState, "version"> {
  return { stock: {}, till: freshLoungeTill(now), collected: 0 };
}

export function loungeStockTotal(stock: LoungeStock): number {
  return LOUNGE_MEALS.reduce((sum, meal) => sum + Math.max(0, stock[meal] ?? 0), 0);
}

const HOUR_MS = 3_600_000;

/**
 * The till and stock as of `now`: what the kitchen served since `till.since`, taken off the stock and added to
 * the takings. Time with nothing to serve, or with the till already full, is not banked for later.
 */
export function settleLounge(
  state: Pick<LoungeState, "stock" | "till">,
  now: Date,
): { stock: LoungeStock; till: LoungeTill } {
  const { till } = state;
  const nowMs = now.getTime();
  const sinceMs = Date.parse(till.since);
  // An empty till starts its window when the kitchen has meals to serve.
  // For an older save that stocked an expired empty till, `since` already
  // records when those meals went in.
  if (till.takings === 0 && loungeStockTotal(state.stock) === 0) {
    return { stock: {}, till: freshLoungeTill(now) };
  }
  const openedAt = till.takings === 0 ? till.since : till.openedAt;
  const fullAtMs = Date.parse(openedAt) + LOUNGE_ECONOMY.tillHoldsHours * HOUR_MS;
  const untilMs = Math.min(nowMs, fullAtMs);
  const due = untilMs > sinceMs ? Math.floor(((untilMs - sinceMs) / HOUR_MS) * LOUNGE_ECONOMY.servesPerHour) : 0;

  const stock: LoungeStock = {};
  let served = 0;
  let takings = till.takings;
  for (const meal of LOUNGE_MEALS) {
    const have = Math.max(0, state.stock[meal] ?? 0);
    const take = Math.min(have, due - served);
    if (take > 0) {
      served += take;
      takings += take * loungeMealPrice(meal);
    }
    if (have - take > 0) stock[meal] = have - take;
  }

  const outOfStock = loungeStockTotal(stock) === 0;
  const keepsClock = served === due && untilMs === nowMs && !outOfStock;
  const nextSinceMs = keepsClock ? sinceMs + (served / LOUNGE_ECONOMY.servesPerHour) * HOUR_MS : nowMs;
  return { stock, till: { takings, since: new Date(nextSinceMs).toISOString(), openedAt } };
}

export interface LoungeTillReading {
  takings: number;
  /** What emptying it now pays, in whole Gold. */
  pay: number;
  full: boolean;
  /** When it fills (ISO). */
  fullAt: string;
}

export function readLoungeTill(till: LoungeTill, now: Date): LoungeTillReading {
  const fullAt = Date.parse(till.openedAt) + LOUNGE_ECONOMY.tillHoldsHours * HOUR_MS;
  return { takings: till.takings, pay: Math.floor(till.takings), full: now.getTime() >= fullAt, fullAt: new Date(fullAt).toISOString() };
}

/** The Lounge as the browser is sent it. */
export interface LoungeView {
  owned: boolean;
  price: number;
  stock: LoungeStock;
  till: LoungeTillReading;
  collected: number;
  servesPerHour: number;
  prices: Record<LoungeMeal, number>;
  version: number;
}

export function loungeView(state: LoungeState | null, now: Date): LoungeView {
  const shown = state ?? { ...newLoungeState(now), version: 0 };
  const settled = settleLounge(shown, now);
  return {
    owned: state !== null,
    price: LOUNGE_PRICE,
    stock: settled.stock,
    till: readLoungeTill(settled.till, now),
    collected: shown.collected,
    servesPerHour: LOUNGE_ECONOMY.servesPerHour,
    prices: Object.fromEntries(LOUNGE_MEALS.map((meal) => [meal, loungeMealPrice(meal)])) as Record<LoungeMeal, number>,
    version: shown.version,
  };
}
