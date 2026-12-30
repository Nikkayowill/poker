/**
 * How long the Market's stock will last. The goods are sold ahead by the shop's own rules, with nothing delivered in
 * between, until the till is full.
 */

import { freshTill, GROCERY_STOCK_BINS, groceryStockBin, groceryStockQuantity, settleTill, type GroceryRates, type GroceryStock, type GroceryStockBin } from "./grocery-economy";
import type { MachineItemId } from "./machine-items";

type SellingRates = Pick<GroceryRates, "soldPerHour" | "wagesPerHour" | "stockCapacityPerHour">;

const HOUR_MS = 3_600_000;
/** More of anything than the shop can sell before its till is full. */
const PLENTY = 100_000;

/** Hours until each kind of goods is gone: 0 once it has, null where it outlasts the till or nothing sells it. */
export type StockHours = Record<GroceryStockBin, number | null>;

function stockAfter(stock: GroceryStock, rates: SellingRates, hours: number): GroceryStock {
  return settleTill(freshTill(new Date(0)), stock, rates, new Date(hours * HOUR_MS)).stock;
}

export function stockHours(stock: GroceryStock, rates: SellingRates, hoursOpen: number): StockHours {
  const lasts = Object.fromEntries(GROCERY_STOCK_BINS.map((bin) => [
    bin, rates.stockCapacityPerHour[bin] > 0 && groceryStockQuantity(stock, bin) <= 0 ? 0 : null,
  ])) as StockHours;
  for (let hour = 1; hour <= Math.ceil(hoursOpen); hour++) {
    const left = stockAfter(stock, rates, Math.min(hour, hoursOpen));
    for (const bin of GROCERY_STOCK_BINS) {
      if (lasts[bin] === null && rates.stockCapacityPerHour[bin] > 0 && groceryStockQuantity(left, bin) <= 0) lasts[bin] = hour;
    }
  }
  return lasts;
}

/** Fresh goods the counter could still sell before the till is full, beyond what it holds. */
export function produceWanted(stock: GroceryStock, rates: SellingRates, hoursOpen: number): number {
  const held = (Object.keys(stock) as MachineItemId[]).find((item) => groceryStockBin(item) === "produce") ?? "carrot";
  const plenty = { ...stock, [held]: (stock[held] ?? 0) + PLENTY };
  const sold = groceryStockQuantity(plenty, "produce") - groceryStockQuantity(stockAfter(plenty, rates, hoursOpen), "produce");
  return Math.max(0, sold - groceryStockQuantity(stock, "produce"));
}

export function aboutHours(hours: number): string {
  return hours <= 1 ? "about an hour" : `about ${hours} hours`;
}
