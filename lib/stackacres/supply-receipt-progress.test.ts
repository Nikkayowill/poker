import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SupplyReceipt } from "@/components/arcade/stackacres/supply-receipt";
import { FRESH_REVIVAL } from "./revival";

it("uses the saved Market total once, even when an earlier order is replayed", () => {
  const html = renderToStaticMarkup(createElement(SupplyReceipt, {
    delivery: { item: "flour", quantity: 2 },
    community: { grocery: 19, shelter: 8, lastDelivery: { item: "stew", quantity: 2 } },
    revival: FRESH_REVIVAL,
    reward: { gold: 60, influence: 2 },
  }));
  expect(html).toContain("Next Market repair");
  expect(html).toContain("19 / 20 goods");
  expect(html).toContain("1 more needed");
  expect(html).not.toMatch(/goal met|repairs complete/i);
});

it.each([8, 10])("keeps all %i shelter goods visible without claiming a repair or another reward", (shelter) => {
  const html = renderToStaticMarkup(createElement(SupplyReceipt, {
    delivery: { item: "wool_blanket", quantity: 2 },
    community: { grocery: 19, shelter },
    revival: FRESH_REVIVAL,
  }));
  expect(html).toContain("Next Town Shelter repair");
  expect(html).toContain(`${shelter} / 8 goods`);
  expect(html).toContain("Supply goal met. Repairs still need materials and Gold.");
  expect(html).not.toMatch(/more needed|repairs complete|Influence|role="status"/i);
});
