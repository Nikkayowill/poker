import { describe, expect, it } from "vitest";
import { intentOf, unitsBeingCollected } from "./farm-actions";

describe("intentOf: the processing track", () => {
  it("keeps two recipes and two machine kinds apart", () => {
    expect(intentOf({ action: "process", recipe: "cheese" })).toBe("process:cheese");
    expect(intentOf({ action: "process", recipe: "cloth" })).toBe("process:cloth");
    expect(intentOf({ action: "place-machine", kind: "mill" })).toBe("place-machine:mill");
    expect(intentOf({ action: "place-machine", kind: "dairy" })).toBe("place-machine:dairy");
  });

  it("keys a sale on its item and quantity, so selling eggs never blocks selling milk", () => {
    expect(intentOf({ action: "sell", buyer: "general-store", item: "eggs", quantity: 4 })).toBe("sell:eggs:4");
    expect(intentOf({ action: "sell", buyer: "general-store", item: "milk", quantity: 4 })).toBe("sell:milk:4");
    expect(intentOf({ action: "sell", buyer: "general-store", item: "cake", quantity: 1 })).toBe("sell:cake:1");
  });
});

describe("intentOf: farm taps that must not swallow each other", () => {
  it("keeps different hunts' shots and exits separate", () => {
    const shot = { action: "take-shot" as const, attemptId: "old", stalk: 30, arrows: [] };
    const leave = { action: "abandon-hunt", attemptId: "old" } as const;
    expect(new Set([
      intentOf(shot), intentOf({ ...shot, attemptId: "new" }),
      intentOf(leave), intentOf({ ...leave, attemptId: "new" }),
    ]).size).toBe(4);
  });

  it("keeps harvests of two different crops apart", () => {
    expect(intentOf({ action: "collect", unitIds: ["a"] })).not.toBe(intentOf({ action: "collect", unitIds: ["b"] }));
    expect(intentOf({ action: "collect", unitIds: ["b", "a"] })).toBe(intentOf({ action: "collect", unitIds: ["a", "b"] }));
    expect(intentOf({ action: "collect" })).toBe("collect");
  });

  it("keeps sowings of one crop on two beds apart", () => {
    const here = intentOf({ action: "stock", stock: "carrot", tx: 1, ty: 2 });
    const there = intentOf({ action: "stock", stock: "carrot", tx: 3, ty: 2 });
    expect(here).not.toBe(there);
    expect(intentOf({ action: "stock", stock: "carrot", inGreenhouse: true })).not.toBe(intentOf({ action: "stock", stock: "carrot" }));
    expect(intentOf({ action: "stock", stock: "carrot", tiles: [{ tx: 1, ty: 2 }, { tx: 2, ty: 2 }] })).not.toBe(here);
  });

  it("keeps a hoe row apart from a single bed at its first square", () => {
    const single = intentOf({ action: "place-soil-tile", tx: 1, ty: 2 });
    const row = intentOf({ action: "place-soil-tile", tx: 1, ty: 2, tiles: [{ tx: 1, ty: 2 }, { tx: 2, ty: 2 }] });
    expect(row).not.toBe(single);
    expect(intentOf({ action: "buy-equipment", kind: "steel_hoe" })).toBe("buy-equipment:steel_hoe");
  });

  it("keeps two grocery fixtures of different kinds bought on the same square apart", () => {
    const fern = intentOf({ action: "grocery-buy", kind: "fern", tx: 5, ty: 5 });
    const flowerbox = intentOf({ action: "grocery-buy", kind: "flowerbox", tx: 5, ty: 5 });
    expect(fern).not.toBe(flowerbox);
    expect(intentOf({ action: "grocery-buy", kind: "fern", tx: 5, ty: 5 })).toBe(fern);
  });

  it("keeps two grocery items moved apart by id, and two hires apart by name", () => {
    expect(intentOf({ action: "grocery-place", id: "a", tx: 1, ty: 1 })).not.toBe(
      intentOf({ action: "grocery-place", id: "b", tx: 1, ty: 1 }),
    );
    expect(intentOf({ action: "grocery-store", id: "a" })).toBe(intentOf({ action: "grocery-place", id: "a", tx: 1, ty: 1 }));
    expect(intentOf({ action: "grocery-hire", name: "june" })).not.toBe(intentOf({ action: "grocery-hire", name: "omar" }));
    expect(intentOf({ action: "grocery-fire", name: "june" })).toBe(intentOf({ action: "grocery-hire", name: "june" }));
  });

  it("reads back which crops an in-flight harvest already names", () => {
    const intents = [
      intentOf({ action: "collect", unitIds: ["a", "b"] }),
      intentOf({ action: "collect", unitIds: ["c"] }),
      intentOf({ action: "collect" }),
      "collect-vat",
      "water:d",
    ];
    expect([...unitsBeingCollected(intents)].sort()).toEqual(["a", "b", "c"]);
  });
});

