import { describe, expect, it } from "vitest";
import { produceWanted, stockHours } from "./grocery-forecast";
import { groceryView, newGroceryState } from "./grocery";
import { freshTill, groceryRates, groceryStockQuantity, settleTill } from "./grocery-economy";
import { layoutCapacity } from "./grocery-layout";

const T0 = new Date("2026-12-30T00:00:00.000Z");
const shop = newGroceryState(T0);
const rates = groceryRates(shop.staff, layoutCapacity(shop.layout));
const soldBy = (stock: Parameters<typeof settleTill>[1], hours: number) =>
  settleTill(freshTill(T0), stock, rates, new Date(T0.getTime() + hours * 3_600_000)).stock;

describe("how long the Market's stock lasts", () => {
  it("counts a bare produce counter as gone already", () => {
    expect(stockHours({}, rates, 24).produce).toBe(0);
  });

  it("names the hour the shop itself runs out", () => {
    const stock = { corn: 40, carrot: 30, eggs: 5 };
    const hours = stockHours(stock, rates, 24).produce!;
    expect(hours).toBeGreaterThan(1);
    expect(groceryStockQuantity(soldBy(stock, hours), "produce")).toBe(0);
    expect(groceryStockQuantity(soldBy(stock, hours - 1), "produce")).toBeGreaterThan(0);
  });

  it("shows the stock as it stands, not as it was last saved", () => {
    const later = new Date(T0.getTime() + 5 * 3_600_000);
    const view = groceryView({ ...shop, stock: { corn: 100 }, version: 1 }, "player", later);
    expect(view.stock).toEqual(soldBy({ corn: 100 }, 5));
    expect(view.stockBins.produce).toBeLessThan(100);
  });

  it("says nothing of goods that outlast the till, or that no fixture sells", () => {
    expect(stockHours({ corn: 100_000 }, rates, 24).produce).toBeNull();
    const noFridge = { ...rates, stockCapacityPerHour: { ...rates.stockCapacityPerHour, "cold-goods": 0 } };
    expect(stockHours({ eggs: 5 }, noFridge, 24)["cold-goods"]).toBeNull();
  });

  it("asks for exactly the produce that keeps the counter going until the till is full", () => {
    for (const stock of [{}, { corn: 12 }, { eggs: 40, corn: 5, bread: 9 }]) {
      const wanted = produceWanted(stock, rates, 10);
      expect(wanted).toBeGreaterThan(0);
      const held = "corn" in stock ? stock.corn! : 0;
      const item = "corn" in stock ? "corn" : "carrot";
      expect(produceWanted({ ...stock, [item]: held + wanted }, rates, 10)).toBe(0);
      expect(groceryStockQuantity(soldBy({ ...stock, [item]: held + wanted }, 10), "produce")).toBe(0);
    }
    expect(produceWanted({ corn: 100_000 }, rates, 10)).toBe(0);
  });
});
