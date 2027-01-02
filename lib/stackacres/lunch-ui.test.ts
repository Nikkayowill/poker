import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Lunch, type LunchProps } from "@/components/arcade/stackacres/lunch";

function lunch(overrides: Partial<LunchProps>, stove = false) {
  return renderToStaticMarkup(createElement(Lunch, {
    meals: [], energy: 90, inventory: {}, busy: false, ask: () => {}, stove, ...overrides,
  }));
}

it("points a newcomer to the store shelf, then explains where to find food", () => {
  const unowned = lunch({ meals: null });
  expect(unowned).toContain("General Store");
  expect(unowned).toContain("Tools");
  expect(unowned).toContain("2,000 Gold");
  expect(unowned).not.toContain("data-packed-meal");
  const empty = lunch({});
  expect(empty).toContain("Bakery");
  expect(empty).not.toContain("<select");
  expect(lunch({}, true)).toContain("Bring a fish");
});

it("shows a separate slot for each serving and only the energy the player can recover", () => {
  const html = lunch({ meals: ["bread", "bread"], inventory: { cake: 2 } });
  expect(html.match(/Eat 1 Bread, \+10 energy/g)).toHaveLength(2);
  expect(html).toContain("Pack Cake, +25 energy, 2 available");
  const full = lunch({ meals: ["meat_sandwich", "bread", "stew"], inventory: { cake: 1 } });
  expect(full).toContain("3/3 packed");
  expect(full).not.toContain("Pack Cake");
});

it("only offers snacks with all ingredients and permits cooking without a bag", () => {
  const stove = lunch({ meals: null, inventory: { meat: 1 } }, true);
  expect(stove).toContain("Seared Meat");
  expect(stove).not.toContain("Meat Sandwich");
  expect(stove).toContain("Cook &amp; eat");
  expect(stove).not.toContain("Cook &amp; pack");
  expect(lunch({ inventory: { meat: 1, bread: 1 } }, true)).toContain("Meat Sandwich");
});
