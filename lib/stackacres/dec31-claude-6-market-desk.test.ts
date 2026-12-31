import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GroceryDesk } from "@/components/arcade/stackacres/grocery-desk";
import { groceryView, newGroceryState, type GroceryState } from "./grocery";

const NOW = new Date("2026-12-31T12:00:00.000Z");

/** The Till tab's advice card, for a new owner whose till was last emptied this many hours ago. */
function advice(hoursOpen: number, state: Partial<GroceryState> = {}) {
  const opened = new Date(NOW.getTime() - hoursOpen * 3_600_000);
  const grocery = groceryView({ ...newGroceryState(opened), version: 0, ...state }, "owner", opened);
  const html = renderToStaticMarkup(
    createElement(GroceryDesk, {
      grocery, tab: "till", inventory: {}, focus: null, gold: 0, unlimitedGold: false,
      saveRef: { current: "save" }, orderFor: () => null,
      onTab: () => {}, onArrange: () => {}, onClose: () => {},
      act: async () => ({ ok: false as const, message: "" }),
      serverNowMs: () => NOW.getTime(),
    }),
  );
  const card = /<section[^>]*aria-label="What to do next"[\s\S]*?<\/section>/.exec(html)![0];
  return card.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
}

describe("the Market desk's advice when the till is full", () => {
  const SHUT = "The shop is shut Nothing is selling. Empty the till below to open again.";

  it("says the shop is shut over bare shelves, with no button to spend or stock", () => {
    expect(advice(25)).toBe(SHUT);
  });

  it("says the same when there is stock and a queue", () => {
    expect(advice(25, { stock: { corn: 100_000 } })).toBe(SHUT);
  });

  it("keeps the usual advice while the shop is open", () => {
    expect(advice(1)).toContain("The produce islands are bare");
    expect(advice(1)).toContain("Stock the shelves");
  });
});
