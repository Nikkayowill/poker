import { describe, expect, it } from "vitest";
import { seededRandom } from "./world";
import { NO_SKILL_XP, xpForLevel } from "./skills";
import {
  HUNTING_WEAPONS,
  HUNTING_WEAPON_DEFS,
  HUNTING_XP,
  LONGBOW_HUNTING_LEVEL,
  MATURE_SHARE,
  PRIME_SHOT_XP,
  QUARRY_CATALOGUE,
  QUARRY_SPECIES,
  FIRST_SIGHTING,
  bestWeapon,
  harvestYield,
  huntingXp,
  isBigGame,
  longbowUnlocked,
  rollSighting,
  sightingFor,
  sightingLabel,
  whyNotTakeable,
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

describe("rollSighting", () => {
  it("never turns up a boar for a hunter with only the bow", () => {
    const random = seededRandom(11);
    for (let i = 0; i < 400; i += 1) expect(rollSighting("bow", random).species).not.toBe("boar");
  });

  it("opens the woods to boar once the Longbow is in hand", () => {
    const random = seededRandom(12);
    const seen = new Set<string>();
    for (let i = 0; i < 600; i += 1) seen.add(rollSighting("longbow", random).species);
    expect(seen.has("boar")).toBe(true);
  });

  it("makes most of the woods' animals grown, and some young", () => {
    const random = seededRandom(13);
    let mature = 0;
    const rolls = 2_000;
    for (let i = 0; i < rolls; i += 1) if (rollSighting("longbow", random).mature) mature += 1;
    expect(mature / rolls).toBeGreaterThan(MATURE_SHARE - 0.05);
    expect(mature / rolls).toBeLessThan(MATURE_SHARE + 0.05);
  });

  it("replays exactly from a seed", () => {
    expect(rollSighting("longbow", seededRandom(5))).toEqual(rollSighting("longbow", seededRandom(5)));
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

  it("names a young animal by its own word", () => {
    expect(sightingLabel({ species: "deer", mature: false })).toBe("Fawn");
    expect(sightingLabel({ species: "deer", mature: true })).toBe("Deer");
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

describe("sightingFor", () => {
  it("sends a hunter with no Hunting XP a grown rabbit, which needs no tag", () => {
    expect(FIRST_SIGHTING).toEqual({ species: "rabbit", mature: true });
    // A roll that would be a young deer, and a Longbow that would allow boar: neither matters on the first hunt.
    expect(sightingFor(0, "longbow", () => 0.99)).toEqual(FIRST_SIGHTING);
    expect(whyNotTakeable(sightingFor(0, "bow"), false)).toBeNull();
  });

  it("rolls as normal once there is XP", () => {
    expect(sightingFor(1, "bow", () => 0.99)).toEqual(rollSighting("bow", () => 0.99));
  });
});
