/** What the Market's screens say about how fast it sells and what is stopping it. */

import { STARTING_CREW, storePerson } from "@/lib/stackacres-td/store-cast";
import {
  GROCERY_ECONOMY, groceryRates, groceryStockBin, groceryStockQuantity, hourEstimate,
  type GroceryRates, type GroceryStock, type GroceryStockBin,
} from "./grocery-economy";
import { DEFAULT_GROCERY_LAYOUT, layoutCapacity, type GroceryPlacement } from "./grocery-layout";
import type { MachineItemId } from "./machine-items";

/** What a newly bought Market clears in a real day with nothing on its shelves but the staples it comes with. */
export function newMarketDay(): number {
  const rates = groceryRates(STARTING_CREW, layoutCapacity(DEFAULT_GROCERY_LAYOUT));
  return Math.floor(hourEstimate({}, rates, GROCERY_ECONOMY.tillHoldsHours).net);
}

/** "Sells about 14 a real hour, so all of it goes in about 3 real days." Null while nothing of its kind sells. */
export function sellTimeLine(item: MachineItemId, quantity: number, stock: GroceryStock, rates: GroceryRates): string | null {
  const bin = groceryStockBin(item);
  const perHour = bin ? Math.min(rates.stockCapacityPerHour[bin], rates.soldPerHour) : 0;
  if (!bin || perHour <= 0) return null;
  // Goods of one kind share the counter, so what is already in the backroom is in the same queue.
  const hours = (groceryStockQuantity(stock, bin) + quantity) / perHour;
  const wait = hours < 1.5 ? "an hour" : hours < 36 ? `${Math.round(hours)} real hours` : `${Math.round(hours / 24)} real days`;
  return `Sells about ${perHour < 10 ? Math.round(perHour * 10) / 10 : Math.round(perHour)} a real hour, so it's all gone in about ${wait}.`;
}

const FIXTURE: Readonly<Record<GroceryStockBin, string>> = {
  produce: "a Produce Island",
  "cold-goods": "a Fridge",
  bakery: "a Bakery Counter",
  "general-goods": "standard Shelves",
};

/** What a kind of goods is waiting for before any of it can sell, or null when it is selling. */
export function binBlock(bin: GroceryStockBin, shop: { staff: readonly string[]; layout: readonly GroceryPlacement[]; rates: GroceryRates }): string | null {
  if (shop.rates.stockCapacityPerHour[bin] > 0) return null;
  const capacity = layoutCapacity(shop.layout);
  const spots = { produce: capacity.produceIslands, "cold-goods": capacity.fridgeSpots, bakery: capacity.bakerySpots, "general-goods": capacity.generalShelfSpots }[bin];
  if (spots <= 0) return `Needs ${FIXTURE[bin]} on the floor to sell.`;
  if (capacity.tills <= 0) return "Needs a checkout lane to sell.";
  const works = (job: string) => shop.staff.some((name) => storePerson(name)?.job === job);
  if (!works("cashier")) return "Hire a cashier to sell this.";
  if (bin === "produce" && !works("produce")) return "Hire a produce clerk to sell this.";
  if (bin !== "produce" && !works("stocker")) return "Hire a stocker to sell this.";
  return "Nobody can reach it to buy it. Check the shop's layout.";
}

/** How many shoppers an hour leave because the produce islands are bare. */
export function bareProducePerHour(stock: GroceryStock, rates: GroceryRates): number {
  return groceryStockQuantity(stock, "produce") > 0 ? 0 : Math.min(rates.stockCapacityPerHour.produce, rates.soldPerHour);
}

/** The share of what shoppers came for that they really get, with what is on the shelves. */
export function serviceNow(stock: GroceryStock, rates: GroceryRates): number {
  if (rates.soldPerHour <= 0) return 0;
  return rates.service * (1 - bareProducePerHour(stock, rates) / rates.soldPerHour);
}
