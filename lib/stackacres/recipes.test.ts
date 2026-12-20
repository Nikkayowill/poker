import { describe, expect, it } from "vitest";
import {
  MAX_INSTANT_BATCHES,
  MAX_RUN_BATCHES,
  RECIPE_CATALOGUE,
  RECIPE_IDS,
  batchesAvailable,
  canStartRecipe,
  isInstantRecipe,
  maxBatchesFor,
  recipeRawGoldValue,
  recipesForMachine,
  scaledInputs,
} from "./recipes";
import { CONTRACT_RUNGS, contractUnitValue } from "./contracts";
import { MACHINE_KINDS } from "./machines";
import {
  isMachineItem,
  isMachineProcessedItem,
  machineItemPurpose,
  machineItemSellPrice,
} from "./machine-items";

describe("RECIPE_CATALOGUE", () => {
  it("eats real inventory items and makes a processed good, never its own output", () => {
    for (const id of RECIPE_IDS) {
      const def = RECIPE_CATALOGUE[id];
      expect(def.inputs.length).toBeGreaterThan(0);
      for (const input of def.inputs) {
        expect(isMachineItem(input.item)).toBe(true);
        expect(input.quantity).toBeGreaterThan(0);
        expect(input.item).not.toBe(def.output.item);
      }
      expect(isMachineProcessedItem(def.output.item)).toBe(true);
      expect(def.output.quantity).toBeGreaterThan(0);
    }
  });

  it("gives every recipe-driven machine kind at least one recipe, and every recipe one machine", () => {
    // The Vat is not recipe-driven; see aging.ts. Nor is the Feed Silo, and
    // nor is the Barn -- it buys comfort and room, not throughput (barn.ts).
    for (const kind of MACHINE_KINDS) {
      if (
        kind === "vat" ||
        kind === "feed_silo" ||
        kind === "cellar" ||
        kind === "farm_kitchen" ||
        kind === "smelter" ||
        kind === "barn"
      ) {
        continue;
      }
      expect(recipesForMachine(kind).length).toBeGreaterThan(0);
    }
    expect(recipesForMachine("dairy")).toEqual(["cheese"]);
    expect(recipesForMachine("oven")).toEqual(["cake", "bread", "biscuits", "pot_pie", "meat_pie"]);
    expect(recipesForMachine("counter")).toEqual(["salad", "coleslaw", "cured_pelt"]);
    expect(recipesForMachine("loom")).toEqual(["cloth", "wool_blanket"]);
  });

  it("puts the Mill and the Oven on a short clock and leaves the rest instant", () => {
    for (const id of RECIPE_IDS) {
      const def = RECIPE_CATALOGUE[id];
      expect(isInstantRecipe(id), id).toBe(def.machine !== "mill" && def.machine !== "oven");
    }
    // A batch must be done about when the next hand is.
    for (const id of recipesForMachine("oven")) {
      expect(RECIPE_CATALOGUE[id].processingMs, id).toBeGreaterThanOrEqual(30_000);
      expect(RECIPE_CATALOGUE[id].processingMs, id).toBeLessThanOrEqual(45_000);
    }
  });

  it("bakes Cake from 2 Eggs, 1 Milk and 1 Flour on the Oven, keeping the id `cake`", () => {
    expect(RECIPE_CATALOGUE.cake.machine).toBe("oven");
    expect(RECIPE_CATALOGUE.cake.output.item).toBe("cake");
    expect(RECIPE_CATALOGUE.cake.inputs).toEqual([
      { item: "eggs", quantity: 2 },
      { item: "milk", quantity: 1 },
      { item: "flour", quantity: 1 },
    ]);
    expect(RECIPE_CATALOGUE.cake.output).toEqual({ item: "cake", quantity: 1 });
  });
});

describe("canStartRecipe", () => {
  it("needs every input of a multi-input recipe, not just some", () => {
    expect(canStartRecipe({ eggs: 2, milk: 1, flour: 1 }, "cake")).toBe(true);
    expect(canStartRecipe({ eggs: 2, milk: 1 }, "cake")).toBe(false);
    expect(canStartRecipe({ eggs: 1, milk: 1, flour: 1 }, "cake")).toBe(false);
    expect(canStartRecipe({ eggs: 9, milk: 0, flour: 9 }, "cake")).toBe(false);
  });

  it("reads a single-input recipe's own input", () => {
    expect(canStartRecipe({ wool: 3 }, "cloth")).toBe(false);
    expect(canStartRecipe({ wool: 4 }, "cloth")).toBe(true);
  });
});

describe("batches", () => {
  const held = (stock: Record<string, number>) => (item: string) => stock[item] ?? 0;

  it("counts whole batches for an instant recipe, not just one", () => {
    expect(batchesAvailable("cheese", held({ milk: 12 }))).toBe(4);
    expect(batchesAvailable("cheese", held({ milk: 2 }))).toBe(0);
    expect(batchesAvailable("coleslaw", held({ cabbage: 9, carrot: 3 }))).toBe(3);
  });

  it("is held by the scarcest input of a multi-input recipe", () => {
    expect(batchesAvailable("cake", held({ eggs: 10, milk: 2, flour: 9 }))).toBe(2);
    expect(batchesAvailable("pot_pie", held({ flour: 5, potato: 4, carrot: 9, onion: 9 }))).toBe(2);
  });

  it("caps an instant run and a queued run at their own limits", () => {
    expect(maxBatchesFor("cheese")).toBe(MAX_INSTANT_BATCHES);
    expect(maxBatchesFor("bread")).toBe(MAX_RUN_BATCHES);
    expect(batchesAvailable("cheese", held({ milk: 3 * 500 }))).toBe(MAX_INSTANT_BATCHES);
    expect(batchesAvailable("bread", held({ flour: 500 }))).toBe(MAX_RUN_BATCHES);
  });

  it("scales every input by the batch count", () => {
    expect(scaledInputs("cake", 3)).toEqual([
      { item: "eggs", quantity: 6 },
      { item: "milk", quantity: 3 },
      { item: "flour", quantity: 3 },
    ]);
  });

  it("keeps a full run of the slowest Oven recipe under a quarter of an hour", () => {
    for (const id of recipesForMachine("oven")) {
      expect(RECIPE_CATALOGUE[id].processingMs * MAX_RUN_BATCHES).toBeLessThanOrEqual(15 * 60 * 1000);
    }
  });
});

describe("the game recipes", () => {
  it("prices the meat pie, the stew and the cured pelt off what their inputs sell for", () => {
    // A Flour at 24, 2 Game Meat at 10, a Potato at 1 and an Onion at 2.
    expect(recipeRawGoldValue("meat_pie")).toBe(47);
    // A Prime Venison at 18, a Game Meat at 10, 2 Potatoes at 1, 2 Carrots at 5 and an Onion at 2.
    expect(recipeRawGoldValue("venison_stew")).toBe(42);
    // One Clean Pelt at 14.
    expect(recipeRawGoldValue("cured_pelt")).toBe(14);
    expect(machineItemSellPrice("meat_pie")).toBe(52);
    expect(machineItemSellPrice("venison_stew")).toBe(47);
    expect(machineItemSellPrice("cured_pelt")).toBe(16);
  });

  it("runs the pie in the Oven, the stew in the Stew Pot and the cure at the Counter", () => {
    expect(RECIPE_CATALOGUE.meat_pie.machine).toBe("oven");
    expect(RECIPE_CATALOGUE.venison_stew.machine).toBe("stew_pot");
    expect(RECIPE_CATALOGUE.cured_pelt.machine).toBe("counter");
  });

  it("makes a Prime Venison the one thing only a prime shot can feed", () => {
    const needsPrime = RECIPE_IDS.filter((id) => RECIPE_CATALOGUE[id].inputs.some((input) => input.item === "prime_venison"));
    expect(needsPrime).toEqual(["venison_stew"]);
  });
});

describe("recipeRawGoldValue", () => {
  it("prices the new dishes off what their inputs sell for", () => {
    // 2 Flour at 24 and an Egg at 12, four to a tray.
    expect(recipeRawGoldValue("biscuits")).toBe(15);
    // A Flour at 24, 2 Potatoes at 1, a Carrot at 5 and an Onion at 2.
    expect(recipeRawGoldValue("pot_pie")).toBe(33);
    // 2 Cabbages at 2 and a Carrot at 5.
    expect(recipeRawGoldValue("coleslaw")).toBe(9);
    // 2 Cloth at 170.
    expect(recipeRawGoldValue("wool_blanket")).toBe(340);
  });

  it("sums every input's sell price per unit of output", () => {
    // 3 Wheat at 7.
    expect(recipeRawGoldValue("flour")).toBe(21);
    // 3 Milk at 120.
    expect(recipeRawGoldValue("cheese")).toBe(360);
    // 4 Fleeces at 40.
    expect(recipeRawGoldValue("cloth")).toBe(160);
    // 2 Eggs at 12, 1 Milk at 120, 1 Flour at 24.
    expect(recipeRawGoldValue("cake")).toBe(2 * 12 + 120 + 24);
  });

  it("never sells a made good for less than its inputs, so crafting never loses to selling raw", () => {
    for (const id of RECIPE_IDS) {
      const def = RECIPE_CATALOGUE[id];
      expect(machineItemSellPrice(def.output.item), id).toBeGreaterThanOrEqual(recipeRawGoldValue(id));
    }
  });

  it("sells every made good for at most 1.15x its raw inputs, so raw goods stay the income", () => {
    for (const id of RECIPE_IDS) {
      const def = RECIPE_CATALOGUE[id];
      expect(machineItemSellPrice(def.output.item), id).toBeLessThanOrEqual(recipeRawGoldValue(id) * 1.15);
    }
  });
});

describe("contract pricing", () => {

  it("pays the same 1.25x premium over unit value on every rung", () => {
    for (const rung of CONTRACT_RUNGS) {
      expect(rung.goldReward, `${rung.item} x${rung.quantity}`).toBe(Math.floor(1.25 * contractUnitValue(rung.item) * rung.quantity));
    }
  });

  it("asks for no Cheese or Cloth", () => {
    expect(CONTRACT_RUNGS.filter((rung) => rung.item === "cheese" || rung.item === "cloth")).toEqual([]);
  });

  it("still pays more per unit than Sell does, for every good a contract asks for", () => {
    for (const rung of CONTRACT_RUNGS) {
      expect(rung.goldReward / rung.quantity).toBeGreaterThan(machineItemSellPrice(rung.item));
    }
  });

  it("pays more Gold and more Influence the more it asks for, within a good", () => {
    for (const item of new Set(CONTRACT_RUNGS.map((rung) => rung.item))) {
      const rungs = CONTRACT_RUNGS.filter((rung) => rung.item === item).sort(
        (a, b) => a.quantity - b.quantity,
      );
      for (let i = 1; i < rungs.length; i += 1) {
        expect(rungs[i].goldReward).toBeGreaterThan(rungs[i - 1].goldReward);
        expect(rungs[i].influenceReward).toBeGreaterThan(rungs[i - 1].influenceReward);
      }
    }
  });
});

describe("machine item purpose hints", () => {
  it("give common raw resources a useful next step", () => {
    expect(machineItemPurpose("wood").toLowerCase()).toContain("building material");
    expect(machineItemPurpose("bluegill")).toContain("stew pot");
    expect(machineItemPurpose("tomato")).toContain("supply orders");
    expect(machineItemPurpose("meat")).toContain("Deep Woods");
    expect(machineItemPurpose("flour")).toContain("recipes");
    expect(machineItemPurpose("straw")).toContain("coop and animal bedding");
  });
});
