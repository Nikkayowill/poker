import { describe, expect, it } from "vitest";
import { freshTill, groceryStockBin, groceryStockRetailValue, GROCERY_ECONOMY, settleTill } from "./grocery-economy";
import { machineItemSellPrice } from "./machine-items";

describe("grocery stock", () => {
  it("maps farm goods to the four backroom bins", () => {
    expect(groceryStockBin("carrot")).toBe("produce");
    expect(groceryStockBin("milk")).toBe("cold-goods");
    expect(groceryStockBin("bread")).toBe("bakery");
    expect(groceryStockBin("cloth")).toBe("general-goods");
  });

  it("consumes stocked goods at retail value, then falls back to wholesale", () => {
    const opened = new Date("2026-12-13T00:00:00.000Z");
    const result = settleTill(
      freshTill(opened),
      { carrot: 2 },
      { soldPerHour: 3, wagesPerHour: 0, stockCapacityPerHour: { produce: 3, "cold-goods": 0, bakery: 0, "general-goods": 0 } },
      new Date(opened.getTime() + 60 * 60 * 1000),
    );
    expect(result.stock.carrot).toBe(0);
    expect(result.till.takings).toBe(2 * machineItemSellPrice("carrot") * GROCERY_ECONOMY.retailMultiplier + GROCERY_ECONOMY.goldPerItem);
    expect(groceryStockRetailValue({ carrot: 2 })).toBe(Math.floor(2 * machineItemSellPrice("carrot") * GROCERY_ECONOMY.retailMultiplier));
  });
});
