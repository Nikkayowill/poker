/**
 * The Lantern Lounge restores energy on the spot, so a snack can never be resold. It is also a business a player
 * can buy.
 */

import { untilNextExchangeDay } from "./exchange";
import { FOOD_ENERGY, type FoodItem } from "./energy";
import { machineItemSellPrice, type MachineItemId } from "./machine-items";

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

/** Without a last order, Gold bought endless energy and endless casts, which paid the Gold back with more on top. */
export const LOUNGE_SNACKS_A_DAY = 6;
export const loungeLastOrders = (now: Date) =>
  `The barkeep's done serving you for ${untilNextExchangeDay(now)}. Eat in your kitchen, or sleep once it's evening.`;

export const LOUNGE_PRICE = 40_000;

export const LOUNGE_MEALS = ["bread", "meat_pie", "venison_stew", "cake"] as const satisfies readonly MachineItemId[];
export type LoungeMeal = (typeof LOUNGE_MEALS)[number];

export function isLoungeMeal(value: string): value is LoungeMeal {
  return (LOUNGE_MEALS as readonly string[]).includes(value);
}

export const LOUNGE_ECONOMY = {
  servesPerHour: 2,
  markup: 1.25,
  tillHoldsHours: 24,
} as const;

export function loungeMealPrice(item: LoungeMeal): number {
  return Math.floor(machineItemSellPrice(item) * LOUNGE_ECONOMY.markup);
}

export type LoungeStock = Partial<Record<LoungeMeal, number>>;

interface LoungeTill {
  takings: number;
  since: string;
  openedAt: string;
}

export interface LoungeState {
  stock: LoungeStock;
  till: LoungeTill;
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

export function settleLounge(
  state: Pick<LoungeState, "stock" | "till">,
  now: Date,
): { stock: LoungeStock; till: LoungeTill } {
  const { till } = state;
  const nowMs = now.getTime();
  const sinceMs = Date.parse(till.since);
  // An empty till starts its window when the kitchen has meals to serve.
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

interface LoungeTillReading {
  takings: number;
  pay: number;
  full: boolean;
  fullAt: string;
}

export function readLoungeTill(till: LoungeTill, now: Date): LoungeTillReading {
  const fullAt = Date.parse(till.openedAt) + LOUNGE_ECONOMY.tillHoldsHours * HOUR_MS;
  return { takings: till.takings, pay: Math.floor(till.takings), full: now.getTime() >= fullAt, fullAt: new Date(fullAt).toISOString() };
}

export interface LoungeForecast {
  /** Meals served from here until the food goes or the till fills, whichever is first. */
  meals: number;
  /** When the last of them is served. */
  servedBy: string;
  /** What emptying the till pays then. */
  pay: number;
  /** Meals still in the kitchen once the till is full. They keep for the next till. */
  left: LoungeStock;
}

/** What the kitchen earns if its owner walks out now, by running the till's own settlement forward. */
export function loungeForecast(state: Pick<LoungeState, "stock" | "till">, now: Date): LoungeForecast | null {
  const from = settleLounge(state, now);
  if (loungeStockTotal(from.stock) === 0) return null;
  const openedAt = from.till.takings === 0 ? from.till.since : from.till.openedAt;
  const fullAt = Date.parse(openedAt) + LOUNGE_ECONOMY.tillHoldsHours * HOUR_MS;
  const end = settleLounge(from, new Date(Math.max(fullAt, now.getTime())));
  const meals = loungeStockTotal(from.stock) - loungeStockTotal(end.stock);
  if (meals === 0) return null;
  const servedBy = Date.parse(from.till.since) + (meals / LOUNGE_ECONOMY.servesPerHour) * HOUR_MS;
  return { meals, servedBy: new Date(servedBy).toISOString(), pay: readLoungeTill(end.till, now).pay, left: end.stock };
}

/** What the kitchen is short of to serve until the till is full, or null when nothing is, or it is not serving. */
export function loungeKitchenNote({ stock, canServe, till }: Pick<LoungeView, "stock" | "canServe" | "till">): string | null {
  const meals = loungeStockTotal(stock);
  if (meals === 0 || till.full) return null;
  const short = canServe - meals;
  if (short <= 0) return null;
  return `${short} more ${short === 1 ? "meal" : "meals"} would keep it serving until the till is full.`;
}

export interface LoungeView {
  owned: boolean;
  price: number;
  stock: LoungeStock;
  /** Meals it could still serve before the till is full. */
  canServe: number;
  till: LoungeTillReading;
  ahead: LoungeForecast | null;
  collected: number;
  servesPerHour: number;
  prices: Record<LoungeMeal, number>;
  version: number;
}

export function loungeView(state: LoungeState | null, now: Date): LoungeView {
  const shown = state ?? { ...newLoungeState(now), version: 0 };
  const settled = settleLounge(shown, now);
  const till = readLoungeTill(settled.till, now);
  const hoursOpen = Math.max(0, Date.parse(till.fullAt) - Date.parse(settled.till.since)) / HOUR_MS;
  return {
    owned: state !== null,
    price: LOUNGE_PRICE,
    stock: settled.stock,
    canServe: till.full ? 0 : Math.floor(hoursOpen * LOUNGE_ECONOMY.servesPerHour),
    till,
    ahead: loungeForecast(settled, now),
    collected: shown.collected,
    servesPerHour: LOUNGE_ECONOMY.servesPerHour,
    prices: Object.fromEntries(LOUNGE_MEALS.map((meal) => [meal, loungeMealPrice(meal)])) as Record<LoungeMeal, number>,
    version: shown.version,
  };
}
