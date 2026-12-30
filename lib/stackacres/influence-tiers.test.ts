import { describe, expect, it } from "vitest";
import {
  INFLUENCE_TIERS,
  applyInfluenceDiscount,
  crossedInfluenceTier,
  influenceDiscountLine,
  influenceTier,
  nextInfluenceTier,
  townFavorLine,
} from "./influence-tiers";

describe("influenceTier", () => {
  it("climbs one rung at a time as cumulative Influence clears each threshold", () => {
    expect(influenceTier(24)).toEqual(INFLUENCE_TIERS[0]);
    expect(influenceTier(25)).toEqual(INFLUENCE_TIERS[1]);
    expect(influenceTier(99)).toEqual(INFLUENCE_TIERS[1]);
    expect(influenceTier(100)).toEqual(INFLUENCE_TIERS[2]);
  });

  it("never regresses -- the top rung holds for any total past its threshold", () => {
    const top = INFLUENCE_TIERS[INFLUENCE_TIERS.length - 1];
    expect(influenceTier(top.threshold)).toEqual(top);
    expect(influenceTier(top.threshold + 1_000_000)).toEqual(top);
  });
});

describe("nextInfluenceTier", () => {
  it("is null once every rung is reached", () => {
    const top = INFLUENCE_TIERS[INFLUENCE_TIERS.length - 1];
    expect(nextInfluenceTier(top.threshold)).toBeNull();
    expect(nextInfluenceTier(top.threshold + 1)).toBeNull();
  });
});

describe("crossedInfluenceTier", () => {
  it("names the rung a settlement just reached", () => {
    expect(crossedInfluenceTier(15, 25)).toEqual(INFLUENCE_TIERS[1]);
    expect(crossedInfluenceTier(90, 100)).toEqual(INFLUENCE_TIERS[2]);
  });

  it("is null when the settlement stayed inside one rung", () => {
    expect(crossedInfluenceTier(0, 24)).toBeNull();
    expect(crossedInfluenceTier(100, 299)).toBeNull();
  });

  it("reports only the highest rung when one settlement clears two", () => {
    expect(crossedInfluenceTier(0, 100)).toEqual(INFLUENCE_TIERS[2]);
    expect(crossedInfluenceTier(0, 1_000)).toEqual(INFLUENCE_TIERS[4]);
  });
});

describe("applyInfluenceDiscount", () => {
  it("floors to a whole Gold rather than rounding", () => {
    expect(applyInfluenceDiscount(999, 25)).toBe(969);
  });

  it("never lets a discount reach zero", () => {
    expect(applyInfluenceDiscount(1, 100_000)).toBe(1);
  });

  it("applies the top rung's discount past its threshold", () => {
    expect(applyInfluenceDiscount(10_000, 750)).toBe(8_500);
    expect(applyInfluenceDiscount(10_000, 999_999)).toBe(8_500);
  });
});

describe("influenceDiscountLine", () => {
  it("names only what the server takes the discount off", () => {
    expect(influenceDiscountLine(INFLUENCE_TIERS[0])).toBe("No discount yet.");
    expect(influenceDiscountLine(INFLUENCE_TIERS[4])).toBe("15% off shovels and feed.");
  });
});

it("says what the town takes off now, and what more Influence is worth", () => {
  expect(townFavorLine(0)).toBe("No discount yet. 25 more Influence to Familiar Face makes it 3%.");
  expect(townFavorLine(31)).toBe("3% off shovels and feed. 69 more Influence to Trusted Supplier makes it 6%.");
  expect(townFavorLine(750)).toBe("15% off shovels and feed.");
});
