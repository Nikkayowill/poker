import { describe, expect, it } from "vitest";
import { STARTING_CREW } from "@/lib/stackacres-td/store-cast";
import { freshTill, groceryRates, groceryStockRetailValue, GROCERY_ECONOMY, settleTill, type GroceryStock } from "./grocery-economy";
import { DEFAULT_GROCERY_LAYOUT, layoutCapacity } from "./grocery-layout";
import { machineItemSellPrice } from "./machine-items";

describe("grocery stock", () => {
  it("stops produce sales when fresh stock runs out", () => {
    const opened = new Date("2026-12-13T00:00:00.000Z");
    const result = settleTill(
      freshTill(opened),
      { carrot: 2 },
      { soldPerHour: 3, wagesPerHour: 0, stockCapacityPerHour: { produce: 3, "cold-goods": 0, bakery: 0, "general-goods": 0 } },
      new Date(opened.getTime() + 60 * 60 * 1000),
    );
    expect(result.stock.carrot).toBe(0);
    expect(result.till.takings).toBe(2 * machineItemSellPrice("carrot") * GROCERY_ECONOMY.retailMultiplier);
    expect(groceryStockRetailValue({ carrot: 2 })).toBe(Math.floor(2 * machineItemSellPrice("carrot") * GROCERY_ECONOMY.retailMultiplier));
  });

  it("sells the same however often it is settled", () => {
    const opened = new Date("2026-12-13T00:07:00.000Z");
    const rates = groceryRates(STARTING_CREW, layoutCapacity(DEFAULT_GROCERY_LAYOUT));
    const stock = { milk: 50, bread: 30, carrot: 400 };
    const end = opened.getTime() + 23 * 3_600_000;
    const once = settleTill(freshTill(opened), stock, rates, new Date(end));
    expect(once.stock.milk).toBeLessThan(5);
    for (const every of [60 * 60_000, 15 * 60_000]) {
      let now = { till: freshTill(opened), stock: stock as GroceryStock };
      for (let at = opened.getTime() + every; at <= end; at += every) now = settleTill(now.till, now.stock, rates, new Date(at));
      expect(Math.abs((now.stock.milk ?? 0) - (once.stock.milk ?? 0))).toBeLessThanOrEqual(1);
      expect(Math.abs((now.stock.bread ?? 0) - (once.stock.bread ?? 0))).toBeLessThanOrEqual(1);
      expect(Math.abs((now.stock.carrot ?? 0) - (once.stock.carrot ?? 0))).toBeLessThanOrEqual(4);
      expect(now.till.takings).toBeGreaterThan(once.till.takings * 0.98);
      expect(now.till.takings).toBeLessThan(once.till.takings * 1.02);
      expect(now.till.wages).toBeCloseTo(once.till.wages);
    }
  });

  it("rings up nothing more once the till is full", () => {
    const opened = new Date("2026-12-13T00:00:00.000Z");
    const rates = groceryRates(STARTING_CREW, layoutCapacity(DEFAULT_GROCERY_LAYOUT));
    const later = (hours: number) => new Date(opened.getTime() + hours * 3_600_000);
    const full = settleTill(freshTill(opened), { milk: 500 }, rates, later(30));
    expect(settleTill(full.till, full.stock, rates, later(60)).till.takings).toBe(full.till.takings);
  });
});
