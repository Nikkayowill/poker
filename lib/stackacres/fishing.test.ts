import { describe, expect, it } from "vitest";
import {
  CAST_RARITY,
  FISH,
  FISH_RARITIES,
  FISH_SPECIES,
  FISHING_WATERS,
  FISHING_DEPTHS,
  biteWeight,
  type FishingDepth,
  PERFECT_CAST,
  castTier,
  fishAbout,
  fishInWater,
  fishLengthLabel,
  isFishingNight,
  pickCaughtFish,
  rarityStars,
  rollFishLength,
  type CastTier,
} from "./fishing";
import { MACHINE_ITEM_CATALOGUE } from "./machine-items";
import { mulberry32 } from "@/lib/seeded-random";

const TIERS = Object.keys(CAST_RARITY) as CastTier[];
const NIGHTS = [false, true];
const BAITS = [false, true];

describe("who lives where", () => {
  it("has fish of every rarity about in both waters, day and night", () => {
    for (const water of FISHING_WATERS) {
      for (const night of NIGHTS) {
        for (const rarity of FISH_RARITIES) expect(fishAbout(rarity, water, night).length).toBeGreaterThan(0);
      }
    }
  });

  it("puts every fish in one water, with a size range", () => {
    expect(FISHING_WATERS.flatMap(fishInWater).sort()).toEqual([...FISH_SPECIES].sort());
    for (const species of FISH_SPECIES) expect(FISH[species].length[1]).toBeGreaterThan(FISH[species].length[0]);
  });

  it("calls it night from six in the evening to six in the morning", () => {
    expect([5.9, 6, 12, 17.9, 18, 23, 24].map(isFishingNight)).toEqual([true, false, false, false, true, true, true]);
  });
});

describe("CAST_RARITY", () => {
  it("adds up to 100 on every row", () => {
    for (const tier of TIERS) {
      for (const odds of Object.values(CAST_RARITY[tier])) {
        expect(FISH_RARITIES.reduce((sum, rarity) => sum + odds[rarity], 0)).toBeCloseTo(100, 6);
      }
    }
  });

  it("gives fewer common fish the farther the cast, and fewer again with bait", () => {
    const common = TIERS.map((tier) => CAST_RARITY[tier].plain.common);
    expect(common).toEqual([...common].sort((a, b) => b - a));
    for (const tier of TIERS) {
      expect(CAST_RARITY[tier].bait.common).toBeLessThan(CAST_RARITY[tier].plain.common);
      expect(CAST_RARITY[tier].bait.rare).toBeGreaterThan(CAST_RARITY[tier].plain.rare);
    }
  });

  it("keeps the legendary fish out of reach of a short cast", () => {
    for (const water of FISHING_WATERS) {
      const species = pickCaughtFish(() => 0.9999999, { water, night: false, bait: true, cast: "short" });
      expect(FISH[species].rarity).toBe("rare");
    }
  });
});

describe("what a cast is worth", () => {
  /** Bluegill 3, trout 9, catfish 26: the lake as it was with three fish, plain and baited. */
  const THREE_FISH: Record<CastTier, readonly [number, number]> = {
    short: [(75 * 3 + 22 * 9 + 3 * 26) / 100, (45 * 3 + 40 * 9 + 15 * 26) / 100],
    mid: [(60 * 3 + 30 * 9 + 10 * 26) / 100, (30 * 3 + 45 * 9 + 25 * 26) / 100],
    long: [(50 * 3 + 35 * 9 + 15 * 26) / 100, (22 * 3 + 48 * 9 + 30 * 26) / 100],
    perfect: [(40 * 3 + 40 * 9 + 20 * 26) / 100, (15 * 3 + 45 * 9 + 40 * 26) / 100],
  };

  const value = (cast: CastTier, bait: boolean, water: (typeof FISHING_WATERS)[number], night: boolean, depth?: FishingDepth) => {
    const odds = CAST_RARITY[cast][bait ? "bait" : "plain"];
    return FISH_RARITIES.reduce((sum, rarity) => {
      const about = fishAbout(rarity, water, night);
      const weight = about.reduce((total, species) => total + biteWeight(species, depth), 0);
      const worth = about.reduce((total, species) => total + biteWeight(species, depth) * MACHINE_ITEM_CATALOGUE[species].sellPrice, 0);
      return sum + (odds[rarity] / 100) * (worth / weight);
    }, 0);
  };

  it("stays within a tenth of what the three-fish lake paid, in both waters, at any hour", () => {
    for (const cast of TIERS) {
      for (const bait of BAITS) {
        for (const water of FISHING_WATERS) {
          for (const night of NIGHTS) {
            for (const depth of [undefined, ...FISHING_DEPTHS]) {
              const ratio = value(cast, bait, water, night, depth) / THREE_FISH[cast][bait ? 1 : 0];
              const label = `${depth} ${cast} ${bait ? "bait" : "plain"} ${water} ${night ? "night" : "day"}`;
              expect(ratio, label).toBeGreaterThan(0.9);
              expect(ratio, label).toBeLessThan(1.1);
            }
          }
        }
      }
    }
  });
});

describe("pickCaughtFish", () => {
  it("only ever gives a fish that lives there and is about", () => {
    const random = mulberry32(4);
    for (const water of FISHING_WATERS) {
      for (const night of NIGHTS) {
        const seen = new Set<string>();
        for (let i = 0; i < 4_000; i += 1) {
          const species = pickCaughtFish(random, { water, night, bait: true, cast: "perfect" });
          seen.add(species);
          expect(FISH[species].water).toBe(water);
          expect(FISH[species].when).not.toBe(night ? "day" : "night");
        }
        expect([...seen].sort()).toEqual(FISH_RARITIES.flatMap((rarity) => fishAbout(rarity, water, night)).sort());
      }
    }
  });

  it("is the same fish for the same rolls", () => {
    const conditions = { water: "lake", night: false, bait: false, cast: "mid" } as const;
    expect(pickCaughtFish(mulberry32(9), conditions)).toBe(pickCaughtFish(mulberry32(9), conditions));
    expect(pickCaughtFish(() => 0, conditions)).toBe("bluegill");
  });
});

describe("castTier", () => {
  it("reads the power bar", () => {
    expect([0, 0.34, 0.35, 0.74, 0.75, 0.96, PERFECT_CAST, 1].map(castTier)).toEqual([
      "short", "short", "mid", "mid", "long", "long", "perfect", "perfect",
    ]);
  });
});

describe("size", () => {
  it("rolls inside the range, mostly in the middle", () => {
    const [min, max] = FISH.trout.length;
    expect(rollFishLength("trout", () => 0)).toBe(min);
    expect(rollFishLength("trout", () => 1)).toBe(max);
    const random = mulberry32(2);
    const rolls = Array.from({ length: 2_000 }, () => rollFishLength("trout", random));
    const big = rolls.filter((mm) => mm > min + (max - min) * 0.9).length;
    expect(big).toBeGreaterThan(0);
    expect(big / rolls.length).toBeLessThan(0.02);
  });

  it("is said in inches, then feet", () => {
    expect(fishLengthLabel(254)).toBe("10.0 in");
    expect(fishLengthLabel(1270)).toBe("4 ft 2 in");
    expect(fishLengthLabel(914.4)).toBe("3 ft");
  });

  it("gives a star per rarity", () => {
    expect(FISH_RARITIES.map(rarityStars)).toEqual([1, 2, 3, 4]);
  });
});
