import { describe, expect, it } from "vitest";
import { missingLine, otherUsesOf, recipeIngredients, recipesUsing, wantedForLine } from "./recipe-uses";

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
    expect(rows.map(missingLine)).toEqual([null, "Need 1 more Carrot", "Need 1 more Onion"]);
    expect(missingLine(recipeIngredients("bread", {})[0])).toBe("Need 1 more Flour. Grind Wheat in the Workshop");
  });
});

