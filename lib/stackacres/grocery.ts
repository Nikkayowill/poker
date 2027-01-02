/** The city grocery as the owner sees it, built by the server from the saved store. */

import { MAX_STOCKERS, STARTING_CREW, storePerson, type StorePerson } from "@/lib/stackacres-td/store-cast";
import { settleGrocery, type Procurement } from "./grocery-orders";
import { npcStock } from "./regional-supply";
import { applicantsFor } from "./grocery-crew";
import { GROCERY_ECONOMY, freshTill, groceryRates, hourEstimate, groceryStockQuantity, groceryStockRetailValue, GROCERY_STOCK_BINS, type GroceryRates, type GroceryStock, type GroceryStockBin, type GroceryTill } from "./grocery-economy";
import { DEFAULT_GROCERY_LAYOUT, layoutCapacity, type GroceryPlacement } from "./grocery-layout";

export function groceryFreeTakeOverEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

export interface GroceryState {
  staff: string[];
  layout: GroceryPlacement[];
  stock: GroceryStock;
  supply?: Procurement;
  till: GroceryTill;
  collected: number;
  loanOwed: number;
  version: number;
}

export interface GroceryView {
  owned: boolean;
  /** How far the farm's clock runs from real time, for running orders forward to the dawns they land on. */
  clockOffset: number;
  day: number;
  supplierProfile: string;
  staff: string[];
  layout: GroceryPlacement[];
  stock: GroceryStock;
  supply?: Procurement;
  stockBins: Record<GroceryStockBin, number>;
  stockRetailValue: number;
  applicants: string[];
  rates: GroceryRates;
  till: GroceryTill;
  collected: number;
  loanOwed: number;
  freeTakeOver: boolean;
  version: number;
}

export function newGroceryState(now: Date): Omit<GroceryState, "version"> {
  return {
    staff: [...STARTING_CREW],
    layout: DEFAULT_GROCERY_LAYOUT.map((item) => ({ ...item })),
    stock: {},
    till: freshTill(now),
    collected: 0,
    loanOwed: 0,
  };
}

export function groceryView(state: GroceryState | null, profileId: string, now: Date, elsewhere: readonly string[] = [], day = 0, offset = 0): GroceryView {
  const settled = state ? settleGrocery(state, profileId, now, offset) : null;
  const shown = state ? (state.supply && settled ? settled : state) : { ...newGroceryState(now), stock: npcStock(profileId, day), version: 0 };
  // Counted as it stands. The stock and till below are the saved ones, which the desk carries forward itself.
  const stock = settled ? settled.stock : shown.stock;
  return {
    owned: state !== null,
    clockOffset: offset,
    day, supplierProfile: profileId, supply: shown.supply,
    staff: shown.staff,
    layout: shown.layout,
    stock: shown.stock,
    stockBins: Object.fromEntries(GROCERY_STOCK_BINS.map((bin) => [bin, groceryStockQuantity(stock, bin)])) as Record<GroceryStockBin, number>,
    stockRetailValue: groceryStockRetailValue(stock),
    applicants: applicantsFor(profileId, now.toISOString().slice(0, 10), [...shown.staff, ...elsewhere]).map((person) => person.name),
    rates: groceryRates(shown.staff, layoutCapacity(shown.layout)),
    till: shown.till,
    collected: shown.collected,
    loanOwed: shown.loanOwed,
    freeTakeOver: groceryFreeTakeOverEnabled(),
    version: shown.version,
  };
}

export function noPostFor(person: StorePerson, state: { staff: readonly string[]; layout: readonly GroceryPlacement[] }): string | null {
  const capacity = layoutCapacity(state.layout);
  const alike = state.staff.filter((name) => storePerson(name)?.job === person.job).length;
  if (person.job === "cashier" && alike >= capacity.tills) return "Every till has a cashier. Add a checkout lane first.";
  if (person.job === "produce" && alike >= capacity.counters) {
    return capacity.counters === 0 ? "There's no produce island to work." : "Every place at the produce counter is taken.";
  }
  if (person.job === "stocker" && alike >= MAX_STOCKERS) return `The stockroom has room for ${MAX_STOCKERS} stockers.`;
  return null;
}

/** Whether goods are on the way or set to reorder, so the shelves won't stay as they are. */
export function hasOrders(supply: Procurement | undefined): boolean {
  return supply !== undefined && (supply.pending.length > 0 || supply.automatic.length > 0);
}

/**
 * What hiring this person adds to one full till, or takes off it, with what is on the shelves now and what is on order.
 * A produce clerk beside empty produce islands is only a wage. Orders are paid from the till, so with any standing the
 * whole shop is run forward the way the server settles it.
 */
export function hireEffect(
  person: Pick<StorePerson, "name">,
  state: { staff: readonly string[]; layout: readonly GroceryPlacement[]; stock: GroceryStock } & Partial<Pick<GroceryView, "supply" | "till" | "supplierProfile" | "clockOffset">>,
  now = new Date(0),
): number {
  const { supply, till } = state;
  if (hasOrders(supply) && till) {
    const full = new Date(now.getTime() + GROCERY_ECONOMY.tillHoldsHours * 3_600_000);
    const net = (staff: readonly string[]) => {
      const from: GroceryState = {
        staff: [...staff], layout: [...state.layout], stock: state.stock, supply, collected: 0, loanOwed: 0, version: 0,
        till: { ...till, since: now.toISOString(), openedAt: now.toISOString() },
      };
      const end = settleGrocery(from, state.supplierProfile ?? "", full, state.clockOffset ?? 0).till;
      return end.takings - end.wages;
    };
    return Math.round(net([...state.staff, person.name]) - net(state.staff));
  }
  const capacity = layoutCapacity(state.layout);
  const net = (staff: readonly string[]) => hourEstimate(state.stock, groceryRates(staff, capacity), GROCERY_ECONOMY.tillHoldsHours).net;
  return Math.round(net([...state.staff, person.name]) - net(state.staff));
}
