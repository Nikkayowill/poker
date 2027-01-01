import { NO_SKILL_XP, xpForLevel } from "./skills";
import { describe, expect, it } from "vitest";
import {
  STACKACRES_STARTING_TIER,
  STACKACRES_TOOL_TIERS,
  STACKACRES_TOOL_TIER_DEFS,
  critBonusQuantity,
  nextToolTier,
  rollHarvestCrit,
  toolExtraGold,
  toolGainLine,
  toStackAcresToolTier,
  toolUpgradePrice,
  type StackAcresToolTier,
} from "./equipment";

describe("the ladder itself", () => {
  it("improves on every axis as it climbs, and never regresses on one", () => {
    for (let i = 1; i < STACKACRES_TOOL_TIERS.length; i += 1) {
      const lower = STACKACRES_TOOL_TIER_DEFS[STACKACRES_TOOL_TIERS[i - 1]];
      const upper = STACKACRES_TOOL_TIER_DEFS[STACKACRES_TOOL_TIERS[i]];
      expect(upper.critChance, `${i}: critChance`).toBeGreaterThan(lower.critChance);
      expect(upper.critBonus, `${i}: critBonus`).toBeGreaterThanOrEqual(lower.critBonus);
      expect(upper.price ?? 0, `${i}: price`).toBeGreaterThan(lower.price ?? 0);
    }
  });
});

describe("nextToolTier and toolUpgradePrice", () => {
  it("walks the ladder in order and stops at the top", () => {
    let tier: StackAcresToolTier | null = STACKACRES_STARTING_TIER;
    const walked: StackAcresToolTier[] = [];
    while (tier) {
      walked.push(tier);
      tier = nextToolTier(tier);
    }
    expect(walked).toEqual([...STACKACRES_TOOL_TIERS]);
  });

  it("has nothing left to sell at the top rung", () => {
    const top = STACKACRES_TOOL_TIERS[STACKACRES_TOOL_TIERS.length - 1];
    expect(nextToolTier(top)).toBeNull();
    expect(toolUpgradePrice(top)).toBeNull();
  });
});

describe("toStackAcresToolTier", () => {
  it("degrades anything else to the starting rung rather than throwing", () => {
    for (const junk of [null, undefined, "", "diamond-spade", 3, {}, []]) {
      expect(toStackAcresToolTier(junk), String(junk)).toBe(STACKACRES_STARTING_TIER);
    }
  });
});

describe("rollHarvestCrit", () => {
  it("rewards only the relevant skill on the same draw, capped at five points", () => {
    const farming = { ...NO_SKILL_XP, farming: xpForLevel(1) };
    const ranching = { ...NO_SKILL_XP, husbandry: 99_999 };
    expect(rollHarvestCrit("trowel", () => 0.064, "carrot", farming)).toBe(true);
    expect(rollHarvestCrit("trowel", () => 0.064, "hen", farming)).toBe(false);
    expect(rollHarvestCrit("trowel", () => 0.109, "hen", ranching)).toBe(true);
    expect(rollHarvestCrit("trowel", () => 0.111, "hen", ranching)).toBe(false);
    expect(rollHarvestCrit("trowel", () => 0.064, "carrot", ranching)).toBe(false);
  });

  it("crits exactly when the roll lands under the rung's own chance", () => {
    for (const tier of STACKACRES_TOOL_TIERS) {
      const chance = STACKACRES_TOOL_TIER_DEFS[tier].critChance;
      if (chance === 0) continue;
      expect(rollHarvestCrit(tier, () => chance - 1e-9, "wheat", NO_SKILL_XP), tier).toBe(true);
      expect(rollHarvestCrit(tier, () => chance, "wheat", NO_SKILL_XP), tier).toBe(false);
      expect(rollHarvestCrit(tier, () => 0.999, "wheat", NO_SKILL_XP), tier).toBe(false);
    }
  });
});

describe("critBonusQuantity", () => {
  it("pays at least one extra unit on a single pick, at every rung", () => {
    for (const tier of STACKACRES_TOOL_TIERS) {
      expect(critBonusQuantity(1, tier), tier).toBe(1);
      expect(critBonusQuantity(2, tier), tier).toBeGreaterThanOrEqual(1);
    }
  });

  it("adds nothing to a line with nothing in it", () => {
    for (const tier of STACKACRES_TOOL_TIERS) {
      expect(critBonusQuantity(0, tier), tier).toBe(0);
      expect(critBonusQuantity(-100, tier), tier).toBe(0);
      expect(critBonusQuantity(Number.NaN, tier), tier).toBe(0);
    }
  });

  it("never adds more than the line itself at any rung", () => {
    for (const tier of STACKACRES_TOOL_TIERS) {
      expect(critBonusQuantity(1_000, tier), tier).toBeLessThanOrEqual(1_000);
    }
  });
});

describe("what a better tool adds", () => {
  const wheat = Array.from({ length: 10 }, () => ({ stock: "wheat" as const, quantity: 4 }));

  it("averages the rich harvests, counted in whole produce as the server gives them", () => {
    // Ten beds of 4 wheat at 7 Gold. A shovel adds 3 a bed, 15 times in 100; a trowel 2 a bed, 6 in 100.
    expect(toolExtraGold("iron-shovel", wheat)).toBeCloseTo(31.5);
    expect(toolExtraGold("trowel", wheat)).toBeCloseTo(8.4);
  });
  it("credits the next tool only with what it adds over the one in hand", () => {
    expect(toolGainLine("trowel", "iron-shovel", 45_000, wheat)).toBe(
      "If you picked everything on your farm once, it would add about 23 Gold over the Trowel. It pays for itself in about 1,948 rounds like that.",
    );
    expect(toolExtraGold("golden-spade", wheat)).toBeGreaterThan(toolExtraGold("iron-shovel", wheat));
  });
  it("promises nothing to a farm with nothing to pick, or one of hogs and steers sold whole", () => {
    expect(toolGainLine("trowel", "iron-shovel", 45_000, [])).toContain("nothing growing");
    expect(toolGainLine("trowel", "iron-shovel", 45_000, [{ stock: "hog", quantity: 200 }])).toContain("nothing growing");
  });
});
