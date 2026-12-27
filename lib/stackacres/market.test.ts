import { describe, expect, it } from "vitest";
import {
  stackacresStockOwnableOutright,
  STACKACRES_SEED_MULTIPLE_TO_OWN,
} from "./market";
import { STACKACRES_CATALOGUE, STACKACRES_STOCK } from "./catalogue";
import { yieldValue } from "./items";

describe("the round trip", () => {

  it("is what the outright multiple being far above one cycle buys", () => {
    for (const stock of STACKACRES_STOCK) {
      expect(yieldValue(stock)).toBeLessThan(
        STACKACRES_CATALOGUE[stock].seedCost * STACKACRES_SEED_MULTIPLE_TO_OWN,
      );
    }
  });
});

describe("the 2026-10-02 lease retune", () => {
  it("makes one leased cycle of every animal and of corn pay a little", () => {
    expect(STACKACRES_CATALOGUE.hen.seedCost).toBe(35);
    expect(STACKACRES_CATALOGUE.pig.seedCost).toBe(170);
    expect(STACKACRES_CATALOGUE.cattle.seedCost).toBe(670);
    expect(STACKACRES_CATALOGUE.corn.seedCost).toBe(75);
    for (const stock of ["hen", "pig", "cattle", "corn", "hog", "steer"] as const) {
      expect(yieldValue(stock)).toBeGreaterThan(STACKACRES_CATALOGUE[stock].seedCost);
    }
  });

  it("never sells a hog or steer outright", () => {
    expect(stackacresStockOwnableOutright("hog")).toBe(false);
    expect(stackacresStockOwnableOutright("steer")).toBe(false);
  });
});

