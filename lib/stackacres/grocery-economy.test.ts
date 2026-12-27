import { describe, expect, it } from "vitest";
import { freshTill, groceryStockRetailValue, GROCERY_ECONOMY, settleTill } from "./grocery-economy";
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
});
