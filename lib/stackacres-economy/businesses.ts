/**
 * Businesses, run through the game's own settlement functions for one real day away from the farm, so what they
 * earn here is what the server would pay.
 */
import { STORE_PEOPLE, STARTING_CREW } from "@/lib/stackacres-td/store-cast";
import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import { freshTill, groceryRates, readTill, settleTill, type GroceryStock } from "@/lib/stackacres/grocery-economy";
import { DEFAULT_GROCERY_LAYOUT, layoutCapacity } from "@/lib/stackacres/grocery-layout";
import { CITY_HOMES, RENT_HOLDS_HOURS } from "@/lib/stackacres/housing";
import { LOUNGE_ECONOMY, LOUNGE_MEALS, loungeMealPrice } from "@/lib/stackacres/lounge";
import { LOAN_TILL_SHARE, loanTerms } from "@/lib/stackacres/market-deal";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import { newRestaurant, restaurantTillPay, settleRestaurant } from "@/lib/stackacres/restaurant";
import { BAKED_DISHES, DISH_IDS, MENU_RULES, deliveryPrice, dishInputs, type DishId, type Venue } from "@/lib/stackacres/restaurant-menu";
import { SERVICE, type RestaurantHire } from "@/lib/stackacres/restaurant-shift";
import { hiringFee } from "@/lib/stackacres/grocery-crew";
import type { Prices } from "./prices";

const DAY = 86_400_000;
const START = Date.parse("2027-01-01T00:00:00.000Z");

export interface MarketDay {
  label: string;
  stock: GroceryStock;
  takings: number;
  wages: number;
  pay: number;
  unitsFromStock: number;
  /** What the same goods would have sold for at the town buyers. */
  stockValueAtBuyers: number;
}

/** One 24-hour till with the opening crew and floor. */
export function marketDay(label: string, stock: GroceryStock, prices: Prices, staff: readonly string[] = STARTING_CREW): MarketDay {
  const rates = groceryRates(staff, layoutCapacity(DEFAULT_GROCERY_LAYOUT));
  const t0 = new Date(START);
  const t1 = new Date(START + DAY);
  const settled = settleTill(freshTill(t0), stock, rates, t1);
  const reading = readTill(settled.till, rates, t1);
  let units = 0;
  let value = 0;
  for (const [item, had] of Object.entries(stock)) {
    const used = (had ?? 0) - (settled.stock[item as MachineItemId] ?? 0);
    units += used;
    value += used * prices[`sell.${item}`];
  }
  return { label, stock, takings: reading.takings, wages: reading.wages, pay: reading.pay, unitsFromStock: units, stockValueAtBuyers: value };
}

export function marketDays(prices: Prices): MarketDay[] {
  return [
    marketDay("Empty shelves, opening crew", {}, prices),
    marketDay("Stocked with potato (sells 1)", { potato: 100_000 }, prices),
    marketDay("Stocked with wheat (sells 7)", { wheat: 100_000 }, prices),
    marketDay("Stocked with tomato (sells 25)", { tomato: 100_000 }, prices),
    marketDay("Stocked with eggplant (sells 44)", { eggplant: 100_000 }, prices),
  ];
}

export interface LoanRow {
  down: number;
  owed: number;
  daysToRepayEmpty: number;
  daysToRepayEggplant: number;
  keptPerDayEmpty: number;
}

export function loanRows(prices: Prices): LoanRow[] {
  const empty = marketDay("", {}, prices).pay;
  const full = marketDay("", { eggplant: 100_000 }, prices);
  const net = full.pay - full.stockValueAtBuyers;
  return [0, 25_000, 50_000, 75_000].map((down) => {
    const { owed } = loanTerms(down);
    return {
      down, owed,
      daysToRepayEmpty: Math.ceil(owed / Math.max(1, Math.floor(empty * LOAN_TILL_SHARE))),
      daysToRepayEggplant: Math.ceil(owed / Math.max(1, Math.floor((net + full.stockValueAtBuyers) * LOAN_TILL_SHARE))),
      keptPerDayEmpty: empty - Math.floor(empty * LOAN_TILL_SHARE),
    };
  });
}

const CREW: Readonly<Record<Venue, RestaurantHire[]>> = {
  restaurant: [{ name: "june", role: "cook" }, { name: "rosa", role: "server" }, { name: "dale", role: "host" }],
  bakery: [{ name: "june", role: "cook" }, { name: "rosa", role: "server" }, { name: "dale", role: "host" }],
};

export function crewHiringCost(staff: readonly RestaurantHire[]): number {
  return staff.reduce((sum, hire) => sum + hiringFee(STORE_PEOPLE.find((p) => p.name === hire.name)!), 0);
}

export interface KitchenDay {
  venue: Venue;
  dishes: DishId[];
  served: number;
  takings: number;
  wages: number;
  pay: number;
  ingredientCost: number;
  ingredientValue: number;
  net: number;
  staffCost: number;
}

/** Fridge loads that split the 300 spaces over whole portions of the menu's dishes. */
function fillFridge(dishes: readonly DishId[]): Record<string, number> {
  const perPlate = dishes.map((dish) => dishInputs(dish).reduce((sum, input) => sum + input.quantity, 0));
  const plates = Math.floor(MENU_RULES.fridgeHolds / perPlate.reduce((a, b) => a + b, 0));
  const fridge: Record<string, number> = {};
  for (const dish of dishes) for (const input of dishInputs(dish)) fridge[input.item] = (fridge[input.item] ?? 0) + input.quantity * plates;
  return fridge;
}

/**
 * One full fridge and one real day left to the crew. `supply` says how the fridge was filled: from the farm (given
 * up at sale value) or ordered from the Market at the delivery price.
 */
export function kitchenDay(venue: Venue, dishes: DishId[], supply: "farm" | "delivery", prices: Prices, staff = CREW[venue]): KitchenDay {
  const fridge = fillFridge(dishes);
  const base = newRestaurant("economy-sim", 0, venue);
  const state = { ...base, staff, fridge, menu: { lunch: dishes, dinner: dishes } };
  const after = settleRestaurant(state, SERVICE.tillDays * STACKACRES_DAY_MS);
  let cost = 0;
  let value = 0;
  for (const [item, had] of Object.entries(fridge)) {
    const used = had - (after.fridge[item as MachineItemId] ?? 0);
    const sell = prices[`sell.${item}`];
    value += used * sell;
    cost += used * (supply === "delivery" ? deliveryPrice(item as MachineItemId) ?? sell : sell);
  }
  const pay = restaurantTillPay(after.till);
  return {
    venue, dishes,
    served: after.shift.served,
    takings: after.till.takings,
    wages: after.till.wages,
    pay,
    ingredientCost: cost,
    ingredientValue: value,
    net: pay - cost,
    staffCost: crewHiringCost(staff),
  };
}

/** The best single dish for each venue and supply route, by trying every one. `has` limits what the farm grows. */
export function bestKitchen(venue: Venue, supply: "farm" | "delivery", prices: Prices, has: (item: string) => boolean = () => true): KitchenDay {
  const pool = venue === "bakery" ? BAKED_DISHES : DISH_IDS;
  return pool
    .filter((dish) => dishInputs(dish).every((input) => (supply === "farm" ? has(input.item) : deliveryPrice(input.item) !== null)))
    .map((dish) => kitchenDay(venue, [dish], supply, prices))
    .sort((a, b) => b.net - a.net)[0] ?? kitchenDay(venue, [venue === "bakery" ? "bread" : "salad"], supply, prices);
}

export interface LoungeRow {
  meal: string;
  price: number;
  sell: number;
  added: number;
  servesPerDay: number;
  netPerDay: number;
}

export function loungeRows(prices: Prices): LoungeRow[] {
  const serves = LOUNGE_ECONOMY.servesPerHour * LOUNGE_ECONOMY.tillHoldsHours;
  return LOUNGE_MEALS.map((meal) => {
    const price = loungeMealPrice(meal);
    const sell = prices[`sell.${meal}`];
    return { meal, price, sell, added: price - sell, servesPerDay: serves, netPerDay: serves * (price - sell) };
  });
}

export function housingPerDay(homes: number, prices: Prices, collectsPerDay = 1): number {
  const hours = Math.min(24, RENT_HOLDS_HOURS * collectsPerDay);
  return homes * prices["rent.hourly"] * hours;
}

export const HOME_COUNT = CITY_HOMES.length;
