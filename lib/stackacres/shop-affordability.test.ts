import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BuyOnce, BuyQuantityControls, SWIPE_FROM_GOLD } from "@/components/arcade/stackacres/shop-parts";

function order(gold: number, pending = false) {
  return renderToStaticMarkup(createElement(BuyQuantityControls, {
    noun: "sack", unitPrice: 50, maxQuantity: 20, gold, pending, onBuy: () => {},
  }));
}

describe("shop order summary", () => {
  it("shows the shortfall and keeps the order price visible", () => {
    const html = order(37);
    expect(html).toContain("Need 13 more Gold");
    expect(html).toMatch(/<button[^>]*disabled[^>]*aria-label="Buy 1, 50 Gold"/);
  });

  it("allows spending the exact balance and limits the displayed maximum", () => {
    const html = order(50);
    expect(html).toContain("0 Gold left");
    expect(html).toContain("Max 1<");
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*aria-label="Buy/);
    expect(order(149)).toContain("Max 2<");
    expect(order(5000)).toContain("Max 20<");
  });

  it("locks all three buttons and avoids projecting another purchase while pending", () => {
    const html = order(70, true);
    expect(html.match(/<button[^>]*disabled/g)).toHaveLength(3);
    expect(html).toContain("Buying…");
    expect(html).not.toContain("Gold left");
  });

  it("keeps single purchases on the same tap and swipe boundary", () => {
    const buy = (price: number) => renderToStaticMarkup(createElement(BuyOnce, {
      price, pending: false, onBuy: () => {},
    }));
    expect(buy(SWIPE_FROM_GOLD - 1)).toContain(">Buy</button>");
    expect(buy(SWIPE_FROM_GOLD)).toContain(`Swipe to buy for ${SWIPE_FROM_GOLD.toLocaleString()} Gold`);
  });
});
