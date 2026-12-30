import { describe, expect, it } from "vitest";
import {
  stackacresStockOwnableOutright,
  STACKACRES_SEED_MULTIPLE_TO_OWN,
} from "./market";
import { STACKACRES_CATALOGUE, STACKACRES_FEED, STACKACRES_STOCK } from "./catalogue";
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

/** The fewest meals a batch can take: an animal arrives fed, and is collected before it is hungry again. */
function feedBill(stock: (typeof STACKACRES_STOCK)[number]): number {
  const { durationMs, hungerMs } = STACKACRES_CATALOGUE[stock];
  const sack = STACKACRES_FEED.feed_sack;
  return hungerMs === null ? 0 : (Math.ceil(durationMs / hungerMs) - 1) * (sack.cost / sack.servings);
}

describe("lease prices", () => {
  it("makes one leased cycle of every animal and of corn pay a little, on feed bought by the sack", () => {
    expect(feedBill("hen")).toBe(16);
    expect(STACKACRES_CATALOGUE.hen.seedCost).toBe(25);
    expect(STACKACRES_CATALOGUE.pig.seedCost).toBe(170);
    expect(STACKACRES_CATALOGUE.cattle.seedCost).toBe(670);
    expect(STACKACRES_CATALOGUE.corn.seedCost).toBe(75);
    for (const stock of ["hen", "pig", "cattle", "corn", "hog", "steer"] as const) {
      expect(yieldValue(stock)).toBeGreaterThan(STACKACRES_CATALOGUE[stock].seedCost + feedBill(stock));
    }
  });

  it("never sells a hog or steer outright", () => {
    expect(stackacresStockOwnableOutright("hog")).toBe(false);
    expect(stackacresStockOwnableOutright("steer")).toBe(false);
  });
});

