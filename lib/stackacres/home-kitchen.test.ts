import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { StackAcresKitchen } from "@/components/arcade/stackacres/stackacres-kitchen";
import { flourChoices } from "./flour-choice";
import type { MachineView } from "./optimistic-actions";

function kitchen(energy: number, baking = false) {
  const machines: MachineView[] = [{
    id: "oven", kind: "oven", status: baking ? "working" : "idle", startedAt: null, readyAt: null,
    recipeId: baking ? "bread" : null, unitsProcessing: baking ? 2 : 0,
    done: false, progress: null, autoFeedsLeft: null, canStart: !baking,
  }];
  const inventory = { flour: 4 };
  const flour = flourChoices(inventory, {
    id: "order", item: "flour", quantity: 4, goldReward: 60, influenceReward: 2,
    status: "open", createdAt: "2026-12-30T00:00:00Z",
  }, machines, null);
  const unused = async () => ({ ok: false });
  return renderToStaticMarkup(createElement(StackAcresKitchen, {
    tab: "cook", machines, energy, inventory, flour, goldBalance: 0,
    note: null, onNote: () => {}, onHandCook: () => {}, orderFor: () => null, busy: () => false,
    onBuild: unused, onMake: unused, onCollect: unused, onEat: unused,
  }));
}

it("does not mark Bread ready or describe a flour spend for free practice at zero energy", () => {
  const html = kitchen(0);
  expect(html).toContain("Practice free");
  expect(html).toContain("4 Flour in barn");
  expect(html).not.toContain("sa-kitchen-card is-ready");
  expect(html).not.toContain("Flour left");
  expect(html).not.toContain("sa-flour-bread");
});

it("keeps the ready highlight off while the oven is occupied", () => {
  const html = kitchen(2, true);
  expect(html).toContain("Oven · In use");
  expect(html).not.toContain("sa-kitchen-card is-ready");
  expect(html).not.toContain("Flour left");
});

it("previews the last point and charges per batch even when one batch makes two loaves", () => {
  const last = kitchen(1);
  expect(last).toContain("sa-kitchen-card is-ready");
  expect(last).toContain('aria-describedby="sa-flour-bread">Cook by hand');
  expect(last).toContain("3 Flour left · 1 short for town");
  expect(last).not.toMatch(/Bake \d+ batches/);
  const two = kitchen(2);
  expect(two).toContain("Bake 2 batches (−2 energy) · 4 Bread");
  expect(two).toContain("2 Flour left · 2 short for town");
});
