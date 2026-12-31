import { describe, expect, it } from "vitest";
import { CAST_MAX_REACH, CAST_MIN_REACH } from "./fishing-cast";
import { nearestShoreSpot, shoreAt, shoreReach } from "./shore-casting";

const TILE = 16;
const lake = (x: number): boolean => x >= 0 && x < 6 * TILE;
const water = (x: number): boolean => lake(x);

describe("shoreAt", () => {
  it("requires dry feet within a step of the water", () => {
    expect(shoreAt(water, { x: 8, y: 40 })).toBeNull();
    expect(shoreAt(water, { x: 6 * TILE + 24, y: 40 })).toBeNull();
  });

  it("finds water a step to the left of dry ground", () => {
    const shore = shoreAt(water, { x: 6 * TILE + 8, y: 40 });
    expect(shore?.side).toBe("left");
    expect(shore?.near).toBeLessThanOrEqual(12);
  });

  it("takes the nearer side, and the preferred one on a tie", () => {
    const both = (x: number) => x < 40 || x >= 80;
    expect(shoreAt(both, { x: 44, y: 0 })?.side).toBe("left");
    expect(shoreAt(both, { x: 76, y: 0 })?.side).toBe("right");
    const tie = (x: number) => x < 45 || x >= 52;
    expect(shoreAt(tie, { x: 48, y: 0 }, "right")?.side).toBe("right");
    expect(shoreAt(tie, { x: 48, y: 0 }, "left")?.side).toBe("left");
  });
});

describe("shoreReach", () => {
  it("keeps the float in the water whatever the power", () => {
    const shore = shoreAt(water, { x: 6 * TILE + 8, y: 40 });
    if (!shore) throw new Error("no shore");
    for (const usual of [CAST_MIN_REACH, 50, CAST_MAX_REACH]) {
      const landed = 6 * TILE + 8 - shoreReach(shore, usual);
      expect(lake(landed)).toBe(true);
    }
  });
});

describe("nearestShoreSpot", () => {
  const open = (tx: number) => tx >= 6;
  it("skips wet and blocked tiles when approaching from a tap on the water", () => {
    const unblocked = (tx: number, ty: number) => tx !== 6 || ty === 3;
    expect(nearestShoreSpot({ x: 5 * TILE, y: 40 }, TILE, unblocked, water)).toEqual({ x: 104, y: 56 });
  });

  it("is null when there is no water in range", () => {
    expect(nearestShoreSpot({ x: 30 * TILE, y: 40 }, TILE, open, water)).toBeNull();
  });
});

