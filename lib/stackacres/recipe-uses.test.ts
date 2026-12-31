import { describe, expect, it } from "vitest";
import { otherUsesOf, recipeIngredients, recipeWorthLine, recipesUsing, wantedForLine, whereToGet } from "./recipe-uses";

describe("wantedForLine", () => {
  it("lists every recipe when more than one wants the item", () => {
    expect(wantedForLine("flour")).toBe("For: Cake, Bread, Biscuits, Pot Pie, Hearty Meat Pie, Fish Fry");
  });

  it("says nothing for an item nothing uses", () => {
    expect(recipesUsing("broccoli")).toEqual([]);
    expect(wantedForLine("broccoli")).toBeNull();
  });

  it("lists hen feed and fishing bait beside the recipes", () => {
    expect(otherUsesOf("spinach")).toEqual(["Hen feed (+1 egg)"]);
    expect(wantedForLine("spinach")).toBe("For: Garden Salad, Hen feed (+1 egg)");
    expect(wantedForLine("lettuce")).toBe("For: Garden Salad, Hen feed");
    expect(wantedForLine("cabbage")).toBe("For: Coleslaw, Hen feed");
    expect(wantedForLine("wheat")).toBe("For: Flour, Hen feed");
    expect(wantedForLine("radish")).toBe("For: Garden Salad, Fishing bait");
    expect(wantedForLine("corn")).toBe("For: Cattle feed (at the Feed Grinder), Fattens hogs");
    expect(otherUsesOf("cattle_feed")).toEqual(["Cattle feed", "Fattens hogs and steers"]);
  });
});

describe("recipeIngredients", () => {
  it("shows what is held and what is still missing", () => {
    const rows = recipeIngredients("stew", { potato: 5, carrot: 1 });
    expect(rows).toEqual([
      { item: "potato", need: 2, have: 5, missing: 0 },
      { item: "carrot", need: 2, have: 1, missing: 1 },
      { item: "onion", need: 1, have: 0, missing: 1 },
    ]);
  });

  it("says where to get whatever is short, crops included", () => {
    expect(recipeIngredients("stew", {}).map(whereToGet)).toEqual(Array(3).fill("Grow it in a bed"));
    expect(recipeIngredients("cake", { milk: 1 }).map(whereToGet)).toEqual(["From your hens", null, "Grind Wheat in the Workshop"]);
    expect(whereToGet(recipeIngredients("fish_chowder", {})[0])).toBe("Fish for it");
  });
});


describe("cookableFirst", () => {
  it("puts the dish the house can make ahead of the ones it cannot, and keeps the rest in order", async () => {
    const { cookableFirst } = await import("./recipe-uses");
    const { recipesForMachine } = await import("./recipes");
    const oven = recipesForMachine("oven");
    expect(oven[0]).not.toBe("bread");
    const withFlour = cookableFirst(oven, { flour: 1 });
    expect(withFlour[0]).toBe("bread");
    expect(withFlour.slice(1)).toEqual(oven.filter((recipe) => recipe !== "bread"));
  });

  it("changes nothing when the cupboard is bare", async () => {
    const { cookableFirst } = await import("./recipe-uses");
    const { recipesForMachine } = await import("./recipes");
    expect(cookableFirst(recipesForMachine("oven"), {})).toEqual(recipesForMachine("oven"));
  });
});

describe("what a batch is worth", () => {
  it("sets what it sells for beside what goes in", () => {
    expect(recipeWorthLine("cheese")).toBe("Sells for 400 Gold. What goes in sells for 360.");
    expect(recipeWorthLine("stew")).toBe("Sells for 14 Gold. What goes in sells for 14.");
    // Two loaves from one Flour.
    expect(recipeWorthLine("bread")).toBe("Sells for 26 Gold. What goes in sells for 24.");
  });
  it("says about when a crop in it has a price that moves", () => {
    expect(recipeWorthLine("cattle_feed")).toContain("sells for about 30.");
  });
});
