import { describe, expect, it } from "vitest";
import { cropPurpose, STACKACRES_CATALOGUE } from "./catalogue";
import { STACKACRES_DAY_MS } from "./clock";
import { STACKACRES_YIELDS, itemSellPrice,
  yieldValue } from "./items";

describe("StackAcres early crop loop", () => {
  it("gives starter crops distinct timing and tending jobs", () => {
    expect(STACKACRES_CATALOGUE.radish).toMatchObject({ seedCost: 2, growDays: 1, needsWater: true });
    expect(STACKACRES_CATALOGUE.carrot).toMatchObject({ seedCost: 1, growDays: 2, needsWater: true });
    expect(STACKACRES_CATALOGUE.potato).toMatchObject({ seedCost: 1, growDays: 3, needsWater: true });
    expect(STACKACRES_CATALOGUE.wheat).toMatchObject({ seedCost: 3, growDays: 4, needsWater: false });
  });

  it("counts every crop in growing days, none longer than eight", () => {
    const days = Object.fromEntries(
      Object.entries(STACKACRES_CATALOGUE)
        .filter(([, def]) => def.growDays !== null)
        .map(([stock, def]) => [stock, def.growDays]),
    );
    expect(days).toEqual({
      radish: 1,
      carrot: 2,
      lettuce: 2,
      spinach: 2,
      onion: 3,
      cabbage: 3,
      potato: 3,
      wheat: 4,
      broccoli: 6,
      pepper: 6,
      bell_pepper: 6,
      celery: 6,
      green_bean: 6,
      tomato: 6,
      corn: 7,
      eggplant: 8,
    });
    for (const growDays of Object.values(days)) expect(growDays).toBeLessThanOrEqual(8);
  });

  it("keeps a crop's nominal duration in step with its days, and animals in real time", () => {
    expect(STACKACRES_CATALOGUE.carrot.durationMs).toBe(2 * STACKACRES_DAY_MS);
    expect(STACKACRES_CATALOGUE.hen.growDays).toBeNull();
    expect(STACKACRES_CATALOGUE.hen.durationMs).toBe(15 * 60 * 1000);
  });

  it("makes the early crop yields reinforce their roles", () => {
    expect(STACKACRES_YIELDS.carrot).toEqual({ item: "carrot", quantity: 3 });
    expect(STACKACRES_YIELDS.potato).toEqual({ item: "potato", quantity: 3 });
    expect(yieldValue("carrot")).toBe(15);
    expect(yieldValue("potato")).toBe(3);
    expect(yieldValue("wheat")).toBe(28);
    expect(yieldValue("wheat")).toBeGreaterThan(yieldValue("carrot"));
    // Wheat intentionally has the larger raw shelf value: its role is chosen
    // because it is no-water utility for hens and the Mill, not because it
    // wins the active carrot loop.
    expect(STACKACRES_CATALOGUE.wheat.needsWater).toBe(false);
  });

  it("pays more per growing day for a watered carrot than for wheat, even under a sprinkler", () => {
    const perDay = (stock: "carrot" | "wheat", extra = 0) => {
      const def = STACKACRES_CATALOGUE[stock];
      const units = STACKACRES_YIELDS[stock].quantity + extra;
      return (units * itemSellPrice(STACKACRES_YIELDS[stock].item) - def.seedCost) / def.growDays!;
    };
    // A sprinkler or rain waters without the hand bonus. Two hand waterings add two carrots.
    expect(perDay("carrot")).toBeGreaterThan(perDay("wheat"));
    expect(perDay("carrot", 2)).toBeGreaterThan(perDay("carrot"));
  });

  it("teaches the four first-session crop jobs", () => {
    expect(cropPurpose("carrot")).toContain("money");
    expect(cropPurpose("potato")).toContain("Stew Pot");
    expect(cropPurpose("radish")).toContain("bait");
    expect(cropPurpose("wheat")).toContain("No watering");
  });
});
