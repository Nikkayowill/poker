import { describe, expect, it } from "vitest";
import { GYM_STATIONS, GYM_STATION_IDS, drainedEnergy, workOutBlock, workOutBlockMessage } from "./fitness";
import { AXE_SWING_ENERGY } from "./axe";
import { MAX_SKILL_LEVEL, levelForXp, xpForLevel } from "./skills";

describe("drainedEnergy", () => {
  it("costs the full amount at level 0 and half at the top", () => {
    expect(drainedEnergy(10, 0)).toBe(10);
    expect(drainedEnergy(10, MAX_SKILL_LEVEL)).toBe(5);
  });

  it("only goes down as Fitness goes up, and never under 1", () => {
    for (const base of [AXE_SWING_ENERGY, 5, 10]) {
      let last = Infinity;
      for (let level = 0; level <= MAX_SKILL_LEVEL; level++) {
        const cost = drainedEnergy(base, level);
        expect(cost).toBeLessThanOrEqual(last);
        expect(cost).toBeGreaterThanOrEqual(1);
        last = cost;
      }
    }
  });

  it("takes a swing from 2 energy to 1 once a farmer is fit enough", () => {
    expect(drainedEnergy(AXE_SWING_ENERGY, 0)).toBe(2);
    expect(drainedEnergy(AXE_SWING_ENERGY, MAX_SKILL_LEVEL)).toBe(1);
  });

  it("treats a bad level as no training", () => {
    expect(drainedEnergy(10, Number.NaN)).toBe(10);
    expect(drainedEnergy(10, -3)).toBe(10);
    expect(drainedEnergy(10, 99)).toBe(5);
  });
});

describe("workOutBlock", () => {
  const rested = { level: 0, energy: 100 };

  it("keeps every station shut while the Gym is a fixer-upper", () => {
    for (const station of GYM_STATION_IDS) {
      expect(workOutBlock({ station, gymStage: 0, ...rested })?.kind).toBe("closed");
    }
  });

  it("opens one more station with each repair stage", () => {
    expect(workOutBlock({ station: "bag", gymStage: 1, ...rested })).toBeNull();
    expect(workOutBlock({ station: "treadmill", gymStage: 1, ...rested })?.kind).toBe("closed");
    expect(workOutBlock({ station: "treadmill", gymStage: 2, ...rested })).toBeNull();
    expect(workOutBlock({ station: "weights", gymStage: 2, ...rested })?.kind).toBe("closed");
    expect(workOutBlock({ station: "weights", gymStage: 3, ...rested })).toBeNull();
  });

  it("stops a station teaching once the farmer has outgrown it", () => {
    expect(workOutBlock({ station: "bag", gymStage: 3, level: 3, energy: 100 })?.kind).toBe("outgrown");
    expect(workOutBlock({ station: "treadmill", gymStage: 3, level: 5, energy: 100 })).toBeNull();
    expect(workOutBlock({ station: "treadmill", gymStage: 3, level: 6, energy: 100 })?.kind).toBe("outgrown");
    expect(workOutBlock({ station: "weights", gymStage: 3, level: MAX_SKILL_LEVEL, energy: 100 })?.kind).toBe("outgrown");
  });

  it("refuses a session the farmer has no energy for, after the other checks", () => {
    expect(workOutBlock({ station: "bag", gymStage: 1, level: 0, energy: GYM_STATIONS.bag.energy - 1 })?.kind).toBe("tired");
    expect(workOutBlock({ station: "bag", gymStage: 0, level: 0, energy: 0 })?.kind).toBe("closed");
  });

  it("says why in words", () => {
    const closed = workOutBlock({ station: "bag", gymStage: 0, ...rested });
    expect(workOutBlockMessage("bag", closed!)).toMatch(/fixer-upper/);
    const outgrown = workOutBlock({ station: "bag", gymStage: 3, level: 3, energy: 100 });
    expect(workOutBlockMessage("bag", outgrown!)).toMatch(/Punching Bag/);
  });
});

describe("the Gym's ladder", () => {
  it("lets the stations together carry a farmer from nothing to the top level", () => {
    expect(GYM_STATIONS.weights.teachesTo).toBe(MAX_SKILL_LEVEL);
    // Each station picks up where the one before stops teaching.
    expect(GYM_STATIONS.bag.teachesTo).toBeLessThan(GYM_STATIONS.treadmill.teachesTo);
    expect(GYM_STATIONS.treadmill.teachesTo).toBeLessThan(GYM_STATIONS.weights.teachesTo);
  });

  it("needs a believable number of sessions to climb each rung", () => {
    const sessions = (from: number, to: number, xp: number) => Math.ceil((xpForLevel(to) - xpForLevel(from)) / xp);
    expect(sessions(0, 3, GYM_STATIONS.bag.xp)).toBeLessThan(40);
    expect(sessions(3, 6, GYM_STATIONS.treadmill.xp)).toBeLessThan(60);
    expect(sessions(6, 10, GYM_STATIONS.weights.xp)).toBeLessThan(100);
    expect(levelForXp(xpForLevel(MAX_SKILL_LEVEL))).toBe(MAX_SKILL_LEVEL);
  });
});
