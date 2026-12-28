import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { NO_SKILL_XP, xpForLevel } from "./skills";
import {
  QUARRY_CATALOGUE,
  QUARRY_SPECIES,
  RIFLE_HUNTING_LEVEL,
  WEAPON_PRICES,
  PRIME_SHOT_XP,
  harvestYield,
  huntingXp,
  rifleUnlocked,
  rollTrail,
  type QuarrySpecies,
} from "./hunting";

describe("rollTrail", () => {
  const count = (roll: Partial<Parameters<typeof rollTrail>[0]>, rolls = 4_000) => {
    const random = mulberry32(12);
    const seen = Object.fromEntries(QUARRY_SPECIES.map((species) => [species, 0])) as Record<QuarrySpecies, number>;
    for (let i = 0; i < rolls; i += 1) seen[rollTrail({ weapon: "rifle", tag: true, hour: 12, ...roll }, random)] += 1;
    return seen;
  };

  it("keeps boar, elk and bear for the rifle", () => {
    for (const species of ["boar", "elk", "bear"] as const) {
      expect(count({ weapon: "bow" })[species]).toBe(0);
      expect(count({})[species]).toBeGreaterThan(0);
    }
  });

  it("keeps to small game with no tag, so energy is never spent on an animal he can't take", () => {
    const seen = count({ tag: false });
    for (const species of QUARRY_SPECIES) expect(seen[species] > 0).toBe(!QUARRY_CATALOGUE[species].bigGame);
  });

  it("leans to deer at first and last light and boar after dark, without shutting anything out", () => {
    expect(count({ hour: 6 }).deer).toBeGreaterThan(count({ hour: 12 }).deer * 1.2);
    expect(count({ hour: 23 }).boar).toBeGreaterThan(count({ hour: 12 }).boar * 1.5);
    for (const hour of [0, 6, 12, 18, 23]) for (const n of Object.values(count({ hour }))) expect(n).toBeGreaterThan(20);
  });

  it("evens out over a day, so the hour is a choice and not free game", () => {
    let deer = 0;
    for (let hour = 0; hour < 24; hour += 1) deer += count({ hour }, 1_000).deer / 24_000;
    expect(deer).toBeGreaterThan(0.23);
    expect(deer).toBeLessThan(0.36);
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

describe("the weapons", () => {
  it("sells the bow for 250 and the rifle for 1,500", () => {
    expect(WEAPON_PRICES).toEqual({ bow: 250, rifle: 1_500 });
  });

  it("holds the rifle back until Hunting level 4", () => {
    expect(rifleUnlocked(NO_SKILL_XP)).toBe(false);
    expect(rifleUnlocked({ ...NO_SKILL_XP, hunting: xpForLevel(RIFLE_HUNTING_LEVEL) - 1 })).toBe(false);
    expect(rifleUnlocked({ ...NO_SKILL_XP, hunting: xpForLevel(RIFLE_HUNTING_LEVEL) })).toBe(true);
  });
});

describe("huntingXp", () => {
  it("pays more for harder game and a little more for a prime shot", () => {
    expect(huntingXp("rabbit", "clean")).toBeLessThan(huntingXp("deer", "clean"));
    expect(huntingXp("deer", "clean")).toBeLessThan(huntingXp("boar", "clean"));
    expect(huntingXp("deer", "prime")).toBe(QUARRY_CATALOGUE.deer.xp + PRIME_SHOT_XP);
    expect(huntingXp("deer", "clean")).toBe(QUARRY_CATALOGUE.deer.xp);
  });

  it("never makes a tagged animal worth more meat and pelts than a boar", () => {
    const value = (species: QuarrySpecies) => QUARRY_CATALOGUE[species].meat * 10 + QUARRY_CATALOGUE[species].pelts * 14;
    for (const species of QUARRY_SPECIES) expect(value(species)).toBeLessThanOrEqual(value("elk") + 4);
  });
});
