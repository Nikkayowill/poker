import { describe, expect, it } from "vitest";
import { seededRandom } from "./world";
import { NO_SKILL_XP, xpForLevel } from "./skills";
import {
  HUNTING_WEAPONS,
  HUNTING_WEAPON_DEFS,
  HUNTING_XP,
  LONGBOW_HUNTING_LEVEL,
  PRIME_SHOT_XP,
  QUARRY_CATALOGUE,
  QUARRY_SPECIES,
  bestWeapon,
  harvestYield,
  huntingXp,
  isBigGame,
  longbowUnlocked,
  rollTrail,
} from "./hunting";

describe("QUARRY_CATALOGUE", () => {
  it("covers every species and always gives at least one piece of meat", () => {
    expect(Object.keys(QUARRY_CATALOGUE).sort()).toEqual([...QUARRY_SPECIES].sort());
    for (const species of QUARRY_SPECIES) expect(QUARRY_CATALOGUE[species].meat).toBeGreaterThanOrEqual(1);
  });

  it("makes deer and boar big game and the rabbit small game", () => {
    expect(isBigGame("deer")).toBe(true);
    expect(isBigGame("boar")).toBe(true);
    expect(isBigGame("rabbit")).toBe(false);
  });

  it("gives pelts only from big game", () => {
    expect(QUARRY_CATALOGUE.rabbit.pelts).toBe(0);
    expect(QUARRY_CATALOGUE.deer.pelts).toBe(1);
    expect(QUARRY_CATALOGUE.boar.pelts).toBe(1);
  });
});

describe("rollTrail", () => {
  const count = (roll: Partial<Parameters<typeof rollTrail>[0]>, rolls = 4_000) => {
    const random = seededRandom(12);
    const seen = { rabbit: 0, deer: 0, boar: 0 };
    for (let i = 0; i < rolls; i += 1) seen[rollTrail({ weapon: "longbow", tag: true, hour: 12, ...roll }, random)] += 1;
    return seen;
  };

  it("never turns up a boar for a hunter with only the bow", () => {
    expect(count({ weapon: "bow" }).boar).toBe(0);
    expect(count({}).boar).toBeGreaterThan(0);
  });

  it("keeps to rabbits with no tag, so energy is never spent on an animal he can't take", () => {
    expect(count({ tag: false })).toEqual({ rabbit: 4_000, deer: 0, boar: 0 });
  });

  it("leans to deer at first and last light and boar after dark, without shutting anything out", () => {
    expect(count({ hour: 6 }).deer).toBeGreaterThan(count({ hour: 12 }).deer * 1.2);
    expect(count({ hour: 23 }).boar).toBeGreaterThan(count({ hour: 12 }).boar * 1.5);
    for (const hour of [0, 6, 12, 18, 23]) for (const n of Object.values(count({ hour }))) expect(n).toBeGreaterThan(100);
  });

  it("evens out over a day, so the hour is a choice and not free game", () => {
    let deer = 0;
    for (let hour = 0; hour < 24; hour += 1) deer += count({ hour }, 1_000).deer / 24_000;
    expect(deer).toBeGreaterThan(0.27);
    expect(deer).toBeLessThan(0.37);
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
  it("names a Hunting Bow and a Longbow, and no camera or rifle", () => {
    expect([...HUNTING_WEAPONS]).toEqual(["bow", "longbow"]);
    expect(HUNTING_WEAPON_DEFS.bow.label).toBe("Hunting Bow");
    expect(HUNTING_WEAPON_DEFS.longbow.label).toBe("Longbow");
  });

  it("gates the Longbow on Hunting level, not on story progress", () => {
    expect(longbowUnlocked(NO_SKILL_XP)).toBe(false);
    expect(bestWeapon(NO_SKILL_XP)).toBe("bow");
    const short = { ...NO_SKILL_XP, hunting: xpForLevel(LONGBOW_HUNTING_LEVEL) - 1 };
    expect(bestWeapon(short)).toBe("bow");
    const earned = { ...NO_SKILL_XP, hunting: xpForLevel(LONGBOW_HUNTING_LEVEL) };
    expect(bestWeapon(earned)).toBe("longbow");
  });

  it("does not let any other skill open the Longbow", () => {
    const farmer = { ...NO_SKILL_XP, farming: 100_000, fishing: 100_000, forestry: 100_000, husbandry: 100_000 };
    expect(bestWeapon(farmer)).toBe("bow");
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
