import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlourDestinations } from "@/components/arcade/stackacres/flour-choices";
import { describe, expect, it } from "vitest";
import type { StackAcresContractRow } from "./contracts";
import { afterFlourSpend, flourChoices, flourFor } from "./flour-choice";
import { MENU_RULES } from "./restaurant-menu";
import { batchesAvailable } from "./recipes";

const posted: StackAcresContractRow = {
  id: "post", item: "flour", quantity: 2, goldReward: 60, influenceReward: 2, status: "open", createdAt: "2026-09-04T00:00:00.000Z",
};
const oven = [{ kind: "oven", status: "idle" }] as const;

describe("one harvest, separate destinations", () => {
  it("previews one batch and all batches without spending or reserving flour", () => {
    const inventory = Object.freeze({ flour: 2 });
    const choices = flourChoices(inventory, posted, oven, null);
    expect(choices.order).toEqual(posted);
    expect(flourFor("bread")).toBe(1);
    expect(afterFlourSpend(choices, flourFor("bread"))).toEqual({ remaining: 1, short: 1 });
    const all = batchesAvailable("bread", (item) => item === "flour" ? inventory.flour : 0);
    expect(afterFlourSpend(choices, flourFor("bread", all))).toEqual({ remaining: 0, short: 2 });
    expect(inventory.flour).toBe(2);
    expect(afterFlourSpend(choices, flourFor("stew"))).toBeNull();
  });

  it("uses the posted quantity and recipe for larger orders, surplus and missing stock", () => {
    const plan = flourChoices({ flour: 6 }, { ...posted, quantity: 4 }, oven, null);
    expect(afterFlourSpend(plan, flourFor("biscuits"))).toEqual({ remaining: 4, short: 0 });
    expect(afterFlourSpend(plan, flourFor("biscuits", 2))).toEqual({ remaining: 2, short: 2 });
    expect(afterFlourSpend(plan, 7)).toBeNull();
    expect(afterFlourSpend(flourChoices({ bread: 20 }, posted, oven, null), 1)).toBeNull();
  });

  it("drops stale warnings when the board changes or a post is gone", () => {
    for (const order of [null, { ...posted, item: "corn" as const }, { ...posted, status: "passed" as const }, { ...posted, status: "fulfilled" as const }]) {
      const plan = flourChoices({ flour: 2 }, order, oven, null);
      expect(plan.order).toBeNull();
      expect(afterFlourSpend(plan, 1)).toEqual({ remaining: 1, short: null });
    }
  });

  it("keeps the owner's fridge separate and counts all ingredients against capacity", () => {
    const state = { fridge: { flour: 1, eggs: MENU_RULES.fridgeHolds - 2 } };
    const plan = flourChoices({ flour: 2 }, posted, oven, { owned: true, state });
    expect(plan.bakery).toEqual({ stored: 1, room: 1 });
    expect(afterFlourSpend(plan, 1)).toEqual({ remaining: 1, short: 1 });
    const full = { fridge: { ...state.fridge, flour: 2 } };
    const after = flourChoices({ flour: 1 }, posted, oven, { owned: true, state: full });
    expect(after.bakery).toEqual({ stored: 2, room: 0 });
    expect(after.held).toBe(1);
    expect(flourChoices({}, posted, oven, { owned: false, state }).bakery).toBeNull();
    expect(flourChoices({}, posted, oven, { owned: true, state: null }).bakery).toBeNull();
  });

  it("shows the choice with the live reward and adds fridge space only for owners", () => {
    const compare = (choices: ReturnType<typeof flourChoices>) =>
      renderToStaticMarkup(createElement(FlourDestinations, { choices })).replace(/<[^>]*>/g, "");
    const barn = { flour: 2 };
    const farm = compare(flourChoices(barn, posted, oven, null));
    expect(farm).toContain("1 Flour → 2 Bread");
    expect(farm).toContain("1 Flour left · 1 short for town");
    expect(farm).toContain("Deliver 2 Flour");
    expect(farm).toContain("60 Gold · 2 Influence");
    expect(farm).not.toContain("Bakery fridge");
    const bakery = { owned: true, state: { fridge: { flour: 1 } } };
    const owner = compare(flourChoices(barn, posted, oven, bakery));
    expect(owner).toContain("Bring 1 → 2 stored");
    const noOrder = compare(flourChoices(barn, null, oven, bakery));
    expect(noOrder).not.toMatch(/Town board|short for town|Order covered/);
  });

  it("distinguishes a missing or occupied oven from one available to bake", () => {
    expect(flourChoices({}, null, [], null).oven).toBeNull();
    expect(flourChoices({}, null, oven, null).oven).toBe("idle");
    expect(flourChoices({}, null, [{ kind: "oven", status: "working" }], null).oven).toBe("working");
  });
});
