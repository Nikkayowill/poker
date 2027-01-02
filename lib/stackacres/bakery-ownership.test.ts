import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BakeryBook } from "@/components/arcade/stackacres/bakery-book";
import { BakerySales, BakeryStock } from "@/components/arcade/stackacres/bakery-till";
import { RestaurantManagerDialogue } from "@/components/arcade/stackacres/restaurant-manager-dialogue";
import { newRestaurant, restaurantTillPay } from "./restaurant";

const owner = () => ({ ...newRestaurant("owner", 0, "bakery"), version: 1 });
const bread = { dish: "bread", mix: 0 } as const;
const noop = () => undefined;

describe("bakery owner's desk", () => {
  it("previews the next batch, including all ingredients, only when the owner could stock it", () => {
    const state = owner();
    state.shift.recipes = [bread, { dish: "biscuits", mix: 1 }];
    state.fridge = { flour: 4, eggs: 1 };
    const book = () => renderToStaticMarkup(createElement(BakeryBook, { state, stock: noop, busy: false }));
    expect(book()).toContain("Flour 4 → 3 · Case 0 → 1 · 33 Gold if sold");
    expect(book()).toContain("Flour 4 → 2 · Eggs 1 → 0");
    expect(state.fridge).toEqual({ flour: 4, eggs: 1 });
    expect(renderToStaticMarkup(createElement(BakeryBook, { state, busy: false }))).not.toContain("Gold if sold");
    state.fridge = {};
    expect(book()).toContain("Flour 0/1");
    expect(book()).not.toContain("Gold if sold");
    expect(renderToStaticMarkup(createElement(BakeryStock, { state, onBook: noop, refill: null }))).toContain("Refill the fridge");
    state.fridge = { flour: 1 };
    state.shift.display = [bread, bread, bread];
    expect(book()).toContain("Case full");
    expect(book()).not.toContain("Gold if sold");
  });

  it("shows stock that needs relisting and keeps the till accessible when the fridge is empty", () => {
    const state = owner();
    state.shift.recipes = [bread];
    state.shift.display = [bread, bread];
    state.menu = { lunch: [], dinner: [] };
    const stock = renderToStaticMarkup(createElement(BakeryStock, { state, onBook: noop, refill: null }));
    expect(stock).toContain("Display case · 2/3");
    expect(stock).toContain("Honey Bread ×2 · Off menu");
    expect(stock).toContain("0 Flour");
    const greeting = renderToStaticMarkup(createElement(RestaurantManagerDialogue, {
      approved: false, busy: false, workLabel: null, deskLabel: "Check the till", line: "Welcome in.", fixLabel: "Stock the fridge",
      onFix: noop, onDesk: noop, onShift: noop, onClose: noop,
    }));
    expect(greeting).toContain("Stock the fridge");
    expect(greeting).toContain("Check the till");
  });

  it("shows the whole Gold deduction and avoids attributing legacy sales to the kitchen", () => {
    const state = owner();
    state.shift.served = 4;
    state.till.takings = 144;
    state.till.wages = 2.25;
    const sales = () => renderToStaticMarkup(createElement(BakerySales, { state })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(sales()).toContain("Breakdown starts after collection");
    expect(sales()).not.toContain("Kitchen orders");
    state.shift.caseSales = { count: 1, takings: 33 };
    expect(sales()).toContain("Case pickups ×1 33 Gold Kitchen orders ×3 111 Gold");
    expect(sales()).toContain("Takings 144 Gold Wages (rounded up) 3 Gold");
    expect(restaurantTillPay(state.till)).toBe(141);
  });
});
