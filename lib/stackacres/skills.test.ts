import { describe, expect, it } from "vitest";
import {
  MAX_SKILL_LEVEL,
  NO_SKILL_XP,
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
import { drainedEnergy } from "./fitness";
import { RIFLE_HUNTING_LEVEL } from "./hunting";
import { fishingBarBonus, forestrySwingsShaved } from "./skills";

describe("the level curve", () => {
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
});

describe("what a level changes", () => {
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
});

describe("what each skill says a level is worth", () => {
  const says = (skill: Parameters<typeof skillProgress>[0]) => skillProgress(skill, 0).blurb;

  it("matches the rules", () => {
    expect(forestrySwingsShaved(2)).toBe(0);
    expect(forestrySwingsShaved(3)).toBe(1);
    expect(says("forestry")).toContain("From level 3, trees take one swing less");
    expect(RIFLE_HUNTING_LEVEL).toBe(4);
    expect(says("hunting")).toContain("level 4 lets you buy the rifle");
    expect(drainedEnergy(100, 1)).toBe(95);
    expect(says("fitness")).toContain("5% off");
    expect([0, 1, 2, 10].map(fishingBarBonus)).toEqual([0, 0.015, 0.02, 0.06]);
    expect(says("fishing")).toContain("Each level makes your bar a little longer");
  });

  it("names the benefit when a farmer advances", () => {
    for (const skill of ["farming", "husbandry"] as const) {
      expect(says(skill)).toContain("0.5 percentage points");
      expect(levelUpLine({ skill, level: 1 })).toContain("Better odds");
    }
    expect(levelUpLine({ skill: "fishing", level: 1 })).toContain("wider");
  });
});
