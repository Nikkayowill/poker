/** What the city grocery earns and what it pays out, per real hour, and the till that holds it. */

import { MAX_STOCKERS, staffAtPosts, storePerson } from "@/lib/stackacres-td/store-cast";
import type { Job } from "@/lib/stackacres-td/work-board";
import { hourlyWage, workRate } from "./grocery-crew";
import type { GroceryCapacity } from "./grocery-layout";
import { STACKACRES_CROPS } from "./catalogue";
import { machineItemSellPrice, type MachineItemId } from "./machine-items";

export const GROCERY_ECONOMY = {
  goldPerItem: 6,
  shelfDemandPerSpot: 0.6,
  produceDemandPerSpot: 4.2,
  perWorker: { cashier: 22, produce: 14, stocker: 20 } satisfies Record<Job, number>,
  wordOfMouth: 0.3,
  appealPerPercent: 4,
  appealMax: 0.5,
  tillHoldsHours: 24,
  retailMultiplier: 1.75,
} as const;

export const GROCERY_STOCK_BINS = ["produce", "cold-goods", "bakery", "general-goods"] as const;
export type GroceryStockBin = (typeof GROCERY_STOCK_BINS)[number];
export type GroceryStock = Partial<Record<MachineItemId, number>>;

const PRODUCE = new Set<MachineItemId>(STACKACRES_CROPS);
const COLD_GOODS = new Set<MachineItemId>(["eggs", "milk", "cheese", "meat", "prime_venison"]);
const BAKERY = new Set<MachineItemId>(["flour", "bread", "cake", "biscuits", "pot_pie", "meat_pie"]);
const GENERAL = new Set<MachineItemId>(["cloth", "stew", "salad", "coleslaw", "wool_blanket", "cattle_feed", "venison_stew", "cured_pelt", "fish_fry", "fish_chowder", "catfish_stew"]);

export function groceryStockBin(item: MachineItemId): GroceryStockBin | null {
  if (PRODUCE.has(item)) return "produce";
  if (COLD_GOODS.has(item)) return "cold-goods";
  if (BAKERY.has(item)) return "bakery";
  if (GENERAL.has(item)) return "general-goods";
  return null;
}

export function groceryStockQuantity(stock: GroceryStock, bin: GroceryStockBin): number {
  return Object.entries(stock).reduce((sum, [item, quantity]) => (
    groceryStockBin(item as MachineItemId) === bin ? sum + Math.max(0, quantity ?? 0) : sum
  ), 0);
}

export function groceryStockRetailValue(stock: GroceryStock): number {
  return Object.entries(stock).reduce((sum, [item, quantity]) => {
    if (!quantity || !groceryStockBin(item as MachineItemId)) return sum;
    return sum + Math.floor(quantity * machineItemSellPrice(item as MachineItemId) * GROCERY_ECONOMY.retailMultiplier);
  }, 0);
}

export type HoldUp = "hire-cashier" | "add-lane" | "hire-produce" | "add-produce" | "hire-stocker" | "add-shelves";

export interface GroceryRates {
  soldPerHour: number;
  takingsPerHour: number;
  wagesPerHour: number;
  netPerHour: number;
  service: number;
  appealBonus: number;
  holdUp: HoldUp | null;
  idle: string[];
  stockCapacityPerHour: Record<GroceryStockBin, number>;
}

export function groceryRates(staff: readonly string[], capacity: GroceryCapacity): GroceryRates {
  const E = GROCERY_ECONOMY;
  const working = staffAtPosts(staff, capacity.tills, capacity.counters);
  const onDuty = new Set(working.map((w) => w.name));
  const capacityOf = (job: Job) =>
    working.filter((w) => w.job === job).reduce((sum, w) => sum + E.perWorker[job] * workRate(w), 0);
  const tills = capacityOf("cashier");
  const produce = capacityOf("produce");
  const stock = capacityOf("stocker");
  const count = (job: Job) => working.filter((w) => w.job === job).length;

  const appealBonus = Math.min(E.appealMax, capacity.appeal / E.appealPerPercent / 100);
  const baseShelf = E.shelfDemandPerSpot * capacity.shelfSpots * (1 + appealBonus);
  const baseProduce = (capacity.counters > 0 ? E.produceDemandPerSpot * capacity.produceSpots : 0) * (1 + appealBonus);

  let service = 1;
  let shelf = baseShelf;
  let fresh = baseProduce;
  let sold = 0;
  for (let i = 0; i < 12; i++) {
    const draw = 1 - E.wordOfMouth + E.wordOfMouth * service;
    shelf = baseShelf * draw;
    fresh = baseProduce * draw;
    sold = Math.min(Math.min(fresh, produce) + Math.min(shelf, stock), tills);
    const demand = shelf + fresh;
    service = demand > 0 ? sold / demand : 0;
  }
  const shelfThroughput = Math.min(stock, tills);
  const stockCapacityPerHour: Record<GroceryStockBin, number> = {
    produce: capacity.produceIslands > 0 ? Math.min(fresh, produce, tills) : 0,
    "cold-goods": capacity.fridgeSpots > 0 ? Math.min(capacity.fridgeSpots * E.shelfDemandPerSpot, shelfThroughput) : 0,
    bakery: capacity.bakerySpots > 0 ? Math.min(capacity.bakerySpots * E.shelfDemandPerSpot, shelfThroughput) : 0,
    "general-goods": Math.min(capacity.generalShelfSpots * E.shelfDemandPerSpot, shelfThroughput),
  };

  const short = {
    tills: Math.max(0, Math.min(fresh, produce) + Math.min(shelf, stock) - tills),
    produce: Math.max(0, fresh - produce),
    shelves: Math.max(0, shelf - stock),
  };
  let holdUp: HoldUp | null = null;
  const worst = Math.max(short.tills, short.produce, short.shelves);
  if (worst >= 1) {
    if (worst === short.tills) holdUp = count("cashier") < capacity.tills ? "hire-cashier" : "add-lane";
    else if (worst === short.produce) holdUp = count("produce") < capacity.counters ? "hire-produce" : "add-produce";
    else holdUp = count("stocker") < MAX_STOCKERS ? "hire-stocker" : "add-shelves";
  }
  if (capacity.counters === 0 && holdUp === null) holdUp = "add-produce";

  const wagesPerHour = staff.reduce((sum, name) => {
    const person = storePerson(name);
    return sum + (person ? hourlyWage(person) : 0);
  }, 0);
  const takingsPerHour = sold * E.goldPerItem;
  return {
    soldPerHour: sold,
    takingsPerHour,
    wagesPerHour,
    netPerHour: takingsPerHour - wagesPerHour,
    service,
    appealBonus,
    holdUp,
    idle: staff.filter((name) => storePerson(name) && !onDuty.has(name)),
    stockCapacityPerHour,
  };
}

export const HOLD_UP_ADVICE: Readonly<Record<HoldUp, string>> = {
  "hire-cashier": "Shoppers are queueing at the tills. Hire a cashier.",
  "add-lane": "Every till is busy. Add a checkout lane, then hire a cashier for it.",
  "hire-produce": "The produce counter can't keep up. Hire a produce clerk.",
  "add-produce": "There's no produce island, so nobody can buy fruit and veg.",
  "hire-stocker": "Shelves are running empty. Hire a stocker.",
  "add-shelves": "The stockers can't keep up. More shelves won't help until they can.",
};

export interface GroceryTill {
  takings: number;
  wages: number;
  since: string;
  openedAt: string;
}

interface TillReading {
  takings: number;
  wages: number;
  pay: number;
  full: boolean;
  fullAt: string;
}

const HOUR_MS = 3_600_000;

export function readTill(till: GroceryTill, rates: Pick<GroceryRates, "takingsPerHour" | "wagesPerHour">, now: Date): TillReading {
  const fullAt = Date.parse(till.openedAt) + GROCERY_ECONOMY.tillHoldsHours * HOUR_MS;
  const until = Math.min(now.getTime(), fullAt);
  const hours = Math.max(0, until - Date.parse(till.since)) / HOUR_MS;
  const takings = till.takings + rates.takingsPerHour * hours;
  const wages = till.wages + rates.wagesPerHour * hours;
  return { takings, wages, pay: Math.max(0, Math.floor(takings - wages)), full: now.getTime() >= fullAt, fullAt: new Date(fullAt).toISOString() };
}

/**
 * Rings up everything since the last settlement. Whole goods are counted from when the till opened, not from the last
 * settlement, so settling every few minutes sells the same as settling once: a fridge sells about two an hour, and
 * rounding each quarter hour down on its own would sell none at all.
 */
export function settleTill(
  till: GroceryTill,
  stock: GroceryStock,
  rates: Pick<GroceryRates, "soldPerHour" | "wagesPerHour" | "stockCapacityPerHour">,
  now: Date,
): { till: GroceryTill; stock: GroceryStock } {
  const until = Math.min(now.getTime(), Date.parse(till.openedAt) + GROCERY_ECONOMY.tillHoldsHours * HOUR_MS);
  const opened = Date.parse(till.openedAt);
  const from = Math.min(until, Math.max(opened, Date.parse(till.since)));
  const hours = Math.max(0, until - from) / HOUR_MS;
  const wholeGoods = (perHour: number) =>
    Math.max(0, Math.floor((perHour * (until - opened)) / HOUR_MS) - Math.floor((perHour * (from - opened)) / HOUR_MS));
  const units = wholeGoods(rates.soldPerHour);
  let retailPremium = 0;
  const nextStock = { ...stock };
  let remaining = units;
  const capacityLeft = Object.fromEntries(
    Object.entries(rates.stockCapacityPerHour).map(([bin, rate]) => [bin, wholeGoods(rate)]),
  ) as Record<GroceryStockBin, number>;
  for (const [rawItem, rawQuantity] of Object.entries(nextStock)) {
    if (remaining <= 0 || !rawQuantity) continue;
    const item = rawItem as MachineItemId;
    const bin = groceryStockBin(item);
    if (!bin || capacityLeft[bin] <= 0) continue;
    const used = Math.min(Math.max(0, rawQuantity), remaining, capacityLeft[bin]);
    nextStock[item] = rawQuantity - used;
    remaining -= used;
    capacityLeft[bin] -= used;
    retailPremium += used * (machineItemSellPrice(item) * GROCERY_ECONOMY.retailMultiplier - GROCERY_ECONOMY.goldPerItem);
  }
  const unfilled = Math.min(remaining, capacityLeft.produce);
  return {
    till: {
      ...till,
      takings: till.takings + (units - unfilled) * GROCERY_ECONOMY.goldPerItem + retailPremium,
      wages: till.wages + rates.wagesPerHour * hours,
      since: new Date(now.getTime()).toISOString(),
    },
    stock: nextStock,
  };
}

/** What the next hours would ring up with what is on the shelves now, settled the way the till is. */
export function hourEstimate(
  stock: GroceryStock,
  rates: Pick<GroceryRates, "soldPerHour" | "wagesPerHour" | "stockCapacityPerHour">,
  hours = 1,
): { takings: number; wages: number; net: number } {
  const { till } = settleTill(freshTill(new Date(0)), stock, rates, new Date(hours * HOUR_MS));
  return { takings: till.takings, wages: till.wages, net: till.takings - till.wages };
}

export function freshTill(now: Date): GroceryTill {
  return { takings: 0, wages: 0, since: now.toISOString(), openedAt: now.toISOString() };
}
