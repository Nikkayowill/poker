import { describe, expect, it } from "vitest";
import {
  FORESTRY_SHAVE_LEVEL,
  MAX_SKILL_LEVEL,
  NO_SKILL_XP,
  SKILL_IDS,
  fishingBarBonus,
  forestrySwingsShaved,
  levelForXp,
  levelUpLine,
  levelUpsBetween,
  mergeSkillXp,
  parseSkillXp,
  skillProgress,
  xpForLevel,
} from "./skills";
import { AXE_LEVELS, skilledAxeDamage, swingsToFell } from "./axe";
import { WOOD_HITS_TO_FELL } from "./wood";

describe("the level curve", () => {
  it("starts at 0 and tops out at 10", () => {
    expect(levelForXp(0)).toBe(0);
    expect(levelForXp(xpForLevel(MAX_SKILL_LEVEL))).toBe(MAX_SKILL_LEVEL);
    expect(levelForXp(1_000_000)).toBe(MAX_SKILL_LEVEL);
  });

  it("asks for more at every level than the one before", () => {
    for (let level = 1; level <= MAX_SKILL_LEVEL; level += 1) {
      expect(xpForLevel(level)).toBeGreaterThan(xpForLevel(level - 1));
    }
  });

  it("is exact at each edge", () => {
    for (let level = 1; level <= MAX_SKILL_LEVEL; level += 1) {
      expect(levelForXp(xpForLevel(level))).toBe(level);
      expect(levelForXp(xpForLevel(level) - 1)).toBe(level - 1);
    }
  });

  it("shrugs off junk", () => {
    expect(levelForXp(Number.NaN)).toBe(0);
    expect(levelForXp(-50)).toBe(0);
  });
});

describe("skillProgress", () => {
  it("reports how far into the level a skill is", () => {
    const progress = skillProgress("forestry", xpForLevel(2) + 10);
    expect(progress.level).toBe(2);
    expect(progress.intoLevel).toBe(10);
    expect(progress.levelSpan).toBe(xpForLevel(3) - xpForLevel(2));
    expect(progress.fraction).toBeCloseTo(10 / progress.levelSpan);
    expect(progress.maxed).toBe(false);
  });

  it("reads full at the top", () => {
    const top = skillProgress("fishing", xpForLevel(MAX_SKILL_LEVEL) + 500);
    expect(top).toMatchObject({ level: MAX_SKILL_LEVEL, fraction: 1, maxed: true, levelSpan: 0 });
  });
});

describe("stored XP", () => {
  it("reads rows and drops anything it does not know", () => {
    expect(
      parseSkillXp([
        { skill: "farming", xp: 12 },
        { skill: "juggling", xp: 99 },
        { skill: "fishing", xp: -4 },
        { skill: "husbandry", xp: "7" },
      ]),
    ).toEqual({ farming: 12, forestry: 0, fishing: 0, husbandry: 7, hunting: 0, fitness: 0 });
  });

  it("keeps the higher reading and never gives XP back", () => {
    expect(mergeSkillXp({ ...NO_SKILL_XP, farming: 9 }, { ...NO_SKILL_XP, farming: 4, fishing: 2 })).toEqual({
      ...NO_SKILL_XP,
      farming: 9,
      fishing: 2,
    });
  });
});

describe("level-ups", () => {
  it("names each skill that crossed a level", () => {
    const after = { ...NO_SKILL_XP, forestry: xpForLevel(1), fishing: xpForLevel(1) - 1 };
    const ups = levelUpsBetween(NO_SKILL_XP, after);
    expect(ups).toEqual([{ skill: "forestry", level: 1 }]);
    expect(levelUpLine(ups[0])).toBe("Forestry is now level 1.");
  });

  it("says nothing when no level changed", () => {
    expect(levelUpsBetween(NO_SKILL_XP, { ...NO_SKILL_XP, farming: 1 })).toEqual([]);
  });
});

describe("what a level changes", () => {
  it("saves a swing only from the shave level up, and only one", () => {
    expect(forestrySwingsShaved(FORESTRY_SHAVE_LEVEL - 1)).toBe(0);
    expect(forestrySwingsShaved(FORESTRY_SHAVE_LEVEL)).toBe(1);
    expect(forestrySwingsShaved(MAX_SKILL_LEVEL)).toBe(1);
  });

  it("cuts a tree by at most one swing and never below one, for every axe and level", () => {
    for (const axe of AXE_LEVELS) {
      const base = swingsToFell(WOOD_HITS_TO_FELL, axe);
      for (let forestry = 0; forestry <= MAX_SKILL_LEVEL; forestry += 1) {
        const swings = Math.ceil(WOOD_HITS_TO_FELL / skilledAxeDamage(WOOD_HITS_TO_FELL, axe, forestry));
        expect(swings).toBeGreaterThanOrEqual(1);
        expect(swings).toBeGreaterThanOrEqual(base - 1);
        expect(swings).toBeLessThanOrEqual(base);
      }
    }
  });

  it("turns the three axes into 3, 2 and 1 swings with no skill, and 2, 1 and 1 with it", () => {
    const swings = (axe: 1 | 2 | 3, forestry: number) =>
      Math.ceil(WOOD_HITS_TO_FELL / skilledAxeDamage(WOOD_HITS_TO_FELL, axe, forestry));
    expect([1, 2, 3].map((axe) => swings(axe as 1 | 2 | 3, 0))).toEqual([3, 2, 1]);
    expect([1, 2, 3].map((axe) => swings(axe as 1 | 2 | 3, 10))).toEqual([2, 1, 1]);
  });

  it("widens the fishing bar a little, never past a quarter of the track", () => {
    expect(fishingBarBonus(0)).toBe(0);
    for (let level = 1; level <= MAX_SKILL_LEVEL; level += 1) {
      expect(fishingBarBonus(level)).toBeGreaterThan(fishingBarBonus(level - 1));
    }
    expect(fishingBarBonus(MAX_SKILL_LEVEL)).toBeLessThanOrEqual(0.08);
    expect(fishingBarBonus(99)).toBe(fishingBarBonus(MAX_SKILL_LEVEL));
  });

  it("names the six skills and no others", () => {
    expect([...SKILL_IDS]).toEqual(["farming", "forestry", "fishing", "husbandry", "hunting", "fitness"]);
  });
});
