import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GroceryDesk, type DeskTab } from "@/components/arcade/stackacres/grocery-desk";
import { groceryView, newGroceryState, type GroceryState } from "./grocery";
import { growDayAt } from "./clock";
import type { StackAcresInventory } from "./inventory";

const NOW = new Date("2026-12-31T12:00:00.000Z");
const HOUR = 3_600_000;
const DAY = growDayAt(NOW.getTime(), 0);

function desk(tab: DeskTab, state: Partial<GroceryState> = {}, inventory: StackAcresInventory = {}, hoursOpen = 0) {
  const opened = new Date(NOW.getTime() - hoursOpen * HOUR);
  const grocery = groceryView({ ...newGroceryState(opened), version: 0, ...state }, "owner", opened, [], DAY);
  const html = renderToStaticMarkup(
    createElement(GroceryDesk, {
      grocery, tab, inventory, focus: null, gold: 0, unlimitedGold: false,
      onTab: () => {}, onArrange: () => {}, onClose: () => {},
      act: async () => ({ ok: false as const, message: "" }),
      serverNowMs: () => NOW.getTime(),
    }),
  );
  return html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
}

describe("the Market desk when stock runs short", () => {
  it("tells a new owner the produce is gone, not to hire", () => {
    const text = desk("till");
    expect(text).toContain("Sold out of produce");
    expect(text).toContain("Order some, or bring crops from your farm.");
    expect(text).toContain("Go to stock");
    expect(text).not.toContain("Hire a produce clerk");
  });

  it("counts crops in the pack apart from the shelves", () => {
    expect(desk("till", {}, { corn: 5 })).toContain("You have 5 in your pack to deliver.");
    expect(desk("stock", {}, { corn: 5 })).toContain("5 in your pack · 0 on shelves");
  });

  it("never counts an unarrived order as stock", () => {
    const supply = { pending: [{ crop: "corn" as const, region: "valley" as const, quantity: 3, arrival: DAY + 1, cost: 91 }], automatic: [], day: DAY, spent: 91 };
    expect(desk("till", { supply })).toContain("3 ordered, due tomorrow, not on the shelves yet.");
    const stock = desk("stock", { supply });
    expect(stock).toContain("Corn · 0 on shelves");
    expect(stock).toContain("produce 0 units");
  });

  it("keeps the staffing advice while there is produce to sell", () => {
    const text = desk("till", { stock: { corn: 500 } });
    expect(text).toContain("Hire a produce clerk");
    expect(text).not.toContain("Sold out of produce");
  });

  it("takes off what has sold since the last save, on both tabs", () => {
    expect(desk("till", { stock: { corn: 3 } }, {}, 2)).toContain("Sold out of produce");
    const stock = desk("stock", { stock: { corn: 3 } }, {}, 2);
    expect(stock).toContain("Corn · 0 on shelves");
    expect(stock).toContain("0 Gold estimated retail value");
  });

  it("says a full till has shut the shop instead of advising a hire", () => {
    const text = desk("till", {}, {}, 25);
    expect(text).toContain("The shop is shut");
    expect(text).not.toContain("Hire a produce clerk");
    expect(text).not.toContain("Sold out of produce");
  });
});
