import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { NO_SKILL_XP, xpForLevel } from "./skills";
import {
  HUNTING_XP,
  LONGBOW_HUNTING_LEVEL,
  PRIME_SHOT_XP,
  QUARRY_SPECIES,
  bestWeapon,
  harvestYield,
  huntingXp,
  longbowUnlocked,
  rollSighting,
  whyNotTakeable,
} from "./hunting";

describe("rollSighting", () => {
  it("never turns up a boar for a hunter with only the bow", () => {
    const random = mulberry32(11);
    for (let i = 0; i < 400; i += 1) expect(rollSighting("bow", random).species).not.toBe("boar");
  });

  it("opens the woods to boar once the Longbow is in hand", () => {
    const random = mulberry32(12);
    const seen = new Set<string>();
    for (let i = 0; i < 600; i += 1) seen.add(rollSighting("longbow", random).species);
    expect(seen.has("boar")).toBe(true);
  });

  it("replays exactly from a seed", () => {
    expect(rollSighting("longbow", mulberry32(5))).toEqual(rollSighting("longbow", mulberry32(5)));
  });
});

describe("whyNotTakeable", () => {
  it("refuses a young animal of any kind, tag or no tag", () => {
    for (const species of QUARRY_SPECIES) {
      expect(whyNotTakeable({ species, mature: false }, true), species).toMatch(/too young/i);
    }
  });

  it("refuses grown big game without a tag, and says where to get one", () => {
    expect(whyNotTakeable({ species: "deer", mature: true }, false)).toMatch(/Hunting Tag/);
    expect(whyNotTakeable({ species: "boar", mature: true }, false)).toMatch(/Supply Store/);
  });

  it("lets a grown rabbit be taken with no tag at all", () => {
    expect(whyNotTakeable({ species: "rabbit", mature: true }, false)).toBeNull();
  });

  it("lets grown big game be taken with a tag", () => {
    expect(whyNotTakeable({ species: "deer", mature: true }, true)).toBeNull();
  });
});

describe("harvestYield", () => {
  it("gives game meat and a pelt for a clean deer", () => {
    expect(harvestYield("deer", "clean")).toEqual({ item: "meat", quantity: 3, pelts: 1 });
  });

  it("gives prime venison for a prime shot at big game", () => {
    expect(harvestYield("deer", "prime")).toEqual({ item: "prime_venison", quantity: 3, pelts: 1 });
    expect(harvestYield("boar", "prime")).toEqual({ item: "prime_venison", quantity: 5, pelts: 1 });
  });

  it("gives plain game meat for a rabbit even on a prime shot", () => {
    expect(harvestYield("rabbit", "prime")).toEqual({ item: "meat", quantity: 1, pelts: 0 });
  });
});

describe("the bows", () => {
  it("gates the Longbow on Hunting level, not on story progress", () => {
    expect(longbowUnlocked(NO_SKILL_XP)).toBe(false);
    expect(bestWeapon(NO_SKILL_XP)).toBe("bow");
    const short = { ...NO_SKILL_XP, hunting: xpForLevel(LONGBOW_HUNTING_LEVEL) - 1 };
    expect(bestWeapon(short)).toBe("bow");
    const earned = { ...NO_SKILL_XP, hunting: xpForLevel(LONGBOW_HUNTING_LEVEL) };
    expect(bestWeapon(earned)).toBe("longbow");
  });
});

describe("huntingXp", () => {
  it("pays more for harder game and a little more for a prime shot", () => {
    expect(HUNTING_XP.rabbit).toBeLessThan(HUNTING_XP.deer);
    expect(HUNTING_XP.deer).toBeLessThan(HUNTING_XP.boar);
    expect(huntingXp("deer", "prime")).toBe(HUNTING_XP.deer + PRIME_SHOT_XP);
    expect(huntingXp("deer", "clean")).toBe(HUNTING_XP.deer);
  });
});
