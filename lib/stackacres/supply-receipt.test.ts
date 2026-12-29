import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SupplyReceipt } from "@/components/arcade/stackacres/supply-receipt";
import { FRESH_REVIVAL } from "./revival";
import type { FilledSupply } from "./institutions";

function receipt(delivery: FilledSupply, grocery = 6, shelter = 3, paid = true, revival = FRESH_REVIVAL) {
  return renderToStaticMarkup(createElement(SupplyReceipt, {
    delivery, community: { grocery, shelter }, revival,
    reward: paid ? { gold: 60, influence: 2 } : undefined,
  }));
}

describe("Supply Board receipts", () => {
  it.each([
    ["flour", "2 Flour to the Market", "baking shelf", "6 / 20"],
    ["bluegill", "2 Bluegill to the Market", "fresh fish", "6 / 20"],
    ["tomato", "2 Tomatoes to the Market", "produce baskets", "6 / 20"],
    ["wool_blanket", "2 Wool Blankets to the Town Shelter", "beds warm", "3 / 8"],
    ["fish_chowder", "2 Fish Chowder to the Town Shelter", "hot supper", "3 / 8"],
  ] as const)("acknowledges %s and shows only the recipient's progress", (item, title, message, goal) => {
    const html = receipt({ item, quantity: 2 });
    expect(html).toContain(title);
    expect(html).toContain(message);
    expect(html).toContain(goal);
    expect(html).toContain("60 Gold · 2 Influence");
  });

  it("distinguishes a supply goal from a completed repair and advances only on saved repairs", () => {
    const delivery = { item: "stew", quantity: 2 } as const;
    expect(receipt(delivery, 0, 8)).toContain("Repairs still need materials and Gold");
    expect(receipt(delivery, 0, 8, true, { ...FRESH_REVIVAL, shelter: 1 })).toContain("8 / 25");
    expect(receipt(delivery, 0, 60, true, { ...FRESH_REVIVAL, shelter: 3 })).toContain("All repairs complete");
  });

  it("recalls the delivery without celebrating or paying it again", () => {
    const html = receipt({ item: "flour", quantity: 2 }, 6, 0, false);
    expect(html).toContain("Last delivery · 2 Flour to the Market");
    expect(html).not.toMatch(/Thanks|60 Gold|Influence|role="status"/);
  });
});
