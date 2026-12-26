import { growDayAt, STACKACRES_DAY_MS, STACKACRES_HOUR_MS, WAKE_HOUR } from "./clock";
import type { StackAcresCrop } from "./catalogue";
import type { GroceryState } from "./grocery";
import { GROCERY_ECONOMY, groceryRates, settleTill } from "./grocery-economy";
import { layoutCapacity } from "./grocery-layout";
import type { Region } from "./regional";
import { offer } from "./regional-supply";

export interface Reorder {
  crop: StackAcresCrop;
  region: Region;
  quantity: number;
}
export interface Delivery extends Reorder {
  arrival: number;
  cost: number;
}
export interface Procurement {
  pending: Delivery[];
  automatic: Reorder[];
  day: number;
  spent: number;
}

export interface OrderIntent extends Reorder {
  mode: "once" | "auto" | "stop";
  day: number;
  version: number;
}

export function procure(state: GroceryState, profile: string, day: number, request: Reorder, automatic: boolean) {
  const { crop, region, quantity } = request;
  const supply = state.supply ?? { pending: [], automatic: [], day, spent: 0 };
  if (supply.pending.some(line => line.crop === crop)) return "Already on the way.";
  const quote = offer(profile, crop, region, day);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > quote.quantity) return "That supplier cannot fill this quantity today.";
  const cost = quote.wholesale * quantity + quote.freight;
  if (state.till.takings - state.till.wages < cost) return "Leave more earnings in the till to cover goods and freight.";
  const delivery = { crop, region, quantity, arrival: quote.arrival, cost };
  return {
    ...state,
    till: { ...state.till, takings: state.till.takings - cost },
    supply: {
      ...supply, day,
      pending: [...supply.pending, delivery],
      spent: supply.spent + cost,
      automatic: automatic ? [...supply.automatic.filter(line => line.crop !== crop), { crop, region, quantity }] : supply.automatic,
    },
  };
}

/** Replay only the open till's selling hours, crediting each delivery after sales
 * up to that morning. Sleeping advances deliveries but cannot create shop hours.
 * The same projection is used on reads and by the version-guarded write. */
export function settleGrocery(state: GroceryState, profile: string, now: Date, offset: number): GroceryState {
  const rates = groceryRates(state.staff, layoutCapacity(state.layout));
  const day = growDayAt(now.getTime(), offset);
  let current = state;
  const settle = (at: Date) => {
    if (Date.parse(current.till.since) < at.getTime()) {
      current = { ...current, ...settleTill(current.till, current.stock, rates, at) };
    }
  };
  if (state.supply && (state.supply.pending.length || state.supply.automatic.length)) {
    const fullAt = Date.parse(state.till.openedAt) + GROCERY_ECONOMY.tillHoldsHours * 3_600_000;
    const lastOpen = growDayAt(fullAt, offset);
    const until = Math.min(day, Math.max(state.supply.day, lastOpen) + 2);
    // At most 24 real hours of trade plus two delivery mornings.
    const first = Math.max(state.supply.day + 1, growDayAt(Date.parse(state.till.since), offset));
    for (let d = first; d <= until; d++) {
      const dawn = d * STACKACRES_DAY_MS + WAKE_HOUR * STACKACRES_HOUR_MS - offset;
      settle(new Date(dawn));
      const supply = current.supply!;
      const stock = { ...current.stock };
      for (const line of supply.pending) {
        if (line.arrival <= d) stock[line.crop] = (stock[line.crop] ?? 0) + line.quantity;
      }
      current = { ...current, stock, supply: { ...supply, day: d, pending: supply.pending.filter(line => line.arrival > d) } };
      if (dawn >= fullAt || rates.stockCapacityPerHour.produce <= 0) continue;
      for (const rule of supply.automatic) {
        if (stock[rule.crop]) continue;
        const result = procure(current, profile, d, rule, true);
        if (typeof result !== "string") current = result;
      }
    }
  }
  settle(now);
  return current;
}
