import { describe, expect, it } from "vitest";
import { clampBuyIn, isStakesTier, STAKES_TIERS, tierForBlinds, TIER_CONFIG } from "./tiers";

describe("the stakes ladder", () => {
  it("keeps TIER_CONFIG and STAKES_TIERS in step", () => {
    expect(Object.keys(TIER_CONFIG).sort()).toEqual([...STAKES_TIERS].sort());
  });

  it("accepts every tier on the ladder and nothing else", () => {
    for (const tier of STAKES_TIERS) expect(isStakesTier(tier)).toBe(true);
    for (const value of ["", "2k", "1K", "1000", null, undefined, 1000, {}]) {
      expect(isStakesTier(value)).toBe(false);
    }
  });

  it("holds minBuyIn === maxBuyIn on every rung", () => {
    for (const tier of STAKES_TIERS) {
      const config = TIER_CONFIG[tier];
      expect(config.minBuyIn).toBe(config.maxBuyIn);
    }
  });

  it("clamps any amount to the rung's one legal buy-in", () => {
    for (const tier of STAKES_TIERS) {
      const { minBuyIn } = TIER_CONFIG[tier];
      expect(clampBuyIn(tier, 0)).toBe(minBuyIn);
      expect(clampBuyIn(tier, Number.MAX_SAFE_INTEGER)).toBe(minBuyIn);
      expect(clampBuyIn(tier, Number.NaN)).toBe(minBuyIn);
      expect(clampBuyIn(tier, -1)).toBe(minBuyIn);
    }
  });

  it("names each tier from its blinds", () => {
    for (const tier of STAKES_TIERS) {
      expect(tierForBlinds(TIER_CONFIG[tier].smallBlind, TIER_CONFIG[tier].bigBlind)).toBe(tier);
    }
    expect(tierForBlinds(1, 2)).toBeNull();
  });
});
