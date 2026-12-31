import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GroceryDesk, type DeskTab } from "@/components/arcade/stackacres/grocery-desk";
import { growDayAt } from "./clock";
import { groceryView, newGroceryState, type GroceryState } from "./grocery";
import type { StackAcresInventory } from "./inventory";

const NOW = new Date("2026-12-31T12:00:00.000Z");

/** One card of the desk, as text, for a new owner whose till was last emptied this many hours ago. */
function card(tab: DeskTab, label: string, hoursOpen: number, state: Partial<GroceryState> = {}, inventory: StackAcresInventory = {}) {
  const opened = new Date(NOW.getTime() - hoursOpen * 3_600_000);
  const grocery = groceryView({ ...newGroceryState(opened), version: 0, ...state }, "owner", opened, [], growDayAt(opened.getTime(), 0));
  const html = renderToStaticMarkup(
    createElement(GroceryDesk, {
      grocery, tab, inventory, focus: null, gold: 0, unlimitedGold: false,
      saveRef: { current: "save" }, orderFor: () => null,
      onTab: () => {}, onArrange: () => {}, onClose: () => {},
      act: async () => ({ ok: false as const, message: "" }),
      serverNowMs: () => NOW.getTime(),
    }),
  );
  const section = html.split("<section").find((part) => part.includes(`aria-label="${label}"`))!;
  return section.slice(section.indexOf(">") + 1).split("</section>")[0]
    .replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
}

const advice = (hoursOpen: number, state?: Partial<GroceryState>) => card("till", "What to do next", hoursOpen, state);

describe("the Market desk's advice when the till is full", () => {
  it("says the shop is shut, with no button to hire or stock", () => {
    expect(advice(25, { stock: { corn: 100_000 } })).toBe("The shop is shut Nothing is selling. Empty the till below to open again.");
  });

  it("tells an owner with bare islands to order before emptying, since the till pays for orders", () => {
    const text = advice(25);
    expect(text).toContain("The shop is shut");
    expect(text).toContain("place any you want before you empty it");
    expect(text).toContain("Stock the shelves");
    expect(text).not.toContain("hiring");
  });

  it("keeps the usual advice while the shop is open", () => {
    expect(advice(1)).toContain("The produce islands are bare");
    expect(advice(1)).not.toContain("shut");
  });
});

describe("the Market desk's Stock tab", () => {
  const deliver = (hoursOpen: number) => card("stock", "Deliver farm goods", hoursOpen, { stock: { corn: 1_000 } }, { corn: 5 });

  it("counts farm goods apart from the backroom", () => {
    expect(deliver(0)).toContain("5 Corn On the farm. 1,000 already in the backroom.");
  });

  it("quotes a selling speed only while the shop is open", () => {
    expect(deliver(0)).toContain("a real hour");
    expect(deliver(0)).not.toContain("shut");
    expect(deliver(25)).toContain("The till is full, so the shop is shut.");
    expect(deliver(25)).not.toContain("a real hour");
  });

  it("never counts an order that has not arrived as stock", () => {
    const day = growDayAt(NOW.getTime(), 0);
    const supply = { pending: [{ crop: "corn" as const, region: "valley" as const, quantity: 3, arrival: day + 1, cost: 91 }], automatic: [], day, spent: 91 };
    expect(card("stock", "Backroom stock", 0, { supply })).toContain("produce 0 units");
    const orders = card("stock", "Regional orders", 0, { supply });
    expect(orders).toContain("Corn · 0 in backroom");
    expect(orders).toContain("On the way");
  });

  it("says how far short the till is instead of a dead order button", () => {
    expect(card("stock", "Regional orders", 0)).toMatch(/Costs \d+ G, till has 0 G/);
    expect(card("stock", "Regional orders", 24)).toMatch(/Order for \d+ G/);
  });
});
