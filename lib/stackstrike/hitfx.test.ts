import { describe, expect, it } from "vitest";
import { bloodSpots, CORPSE, corpsePose, fallSide, hitSquash, spray } from "./hitfx";

/** A roll that walks through 0..1 so the tests do not depend on Math.random. */
function counter(): () => number {
  let n = 0;
  return () => {
    n += 1;
    return ((n * 0.37) % 1 + 1) % 1;
  };
}

describe("hitSquash", () => {
  it("is plain when not hurt", () => {
    expect(hitSquash(0, 0.1)).toEqual({ x: 1, y: 1 });
  });
  it("squashes down and widens, most at the start", () => {
    const fresh = hitSquash(0.1, 0.1);
    const late = hitSquash(0.02, 0.1);
    expect(fresh.x).toBeGreaterThan(1);
    expect(fresh.y).toBeLessThan(1);
    expect(late.x).toBeLessThan(fresh.x);
  });
});

describe("corpsePose", () => {
  it("starts upright and ends flat on the side it fell", () => {
    expect(corpsePose(0, 1).tilt).toBe(0);
    expect(corpsePose(CORPSE.fall + 0.5, 1).tilt).toBeCloseTo(Math.PI / 2, 5);
    expect(corpsePose(CORPSE.fall + 0.5, -1).tilt).toBeCloseTo(-Math.PI / 2, 5);
  });
  it("falls faster as it goes", () => {
    const early = corpsePose(CORPSE.fall * 0.25, 1).tilt;
    const mid = corpsePose(CORPSE.fall * 0.5, 1).tilt;
    expect(mid - early).toBeGreaterThan(early);
  });
  it("lies fully visible, then fades and is gone", () => {
    expect(corpsePose(CORPSE.fall + CORPSE.lie - 0.01, 1).alpha).toBe(1);
    const half = corpsePose(CORPSE.fall + CORPSE.lie + CORPSE.fade / 2, 1);
    expect(half.alpha).toBeCloseTo(0.5, 5);
    expect(half.gone).toBe(false);
    expect(corpsePose(CORPSE.fall + CORPSE.lie + CORPSE.fade + 0.01, 1).gone).toBe(true);
  });
});

describe("fallSide", () => {
  it("falls the way the blow was heading", () => {
    expect(fallSide(0, 0)).toBe(1);
    expect(fallSide(Math.PI, 0)).toBe(-1);
  });
  it("picks a side from the fallback for a blast", () => {
    expect(fallSide(undefined, 2)).toBe(1);
    expect(fallSide(undefined, 3)).toBe(-1);
  });
});

describe("spray", () => {
  it("throws most of the blood forward along the shot", () => {
    const flecks = spray(0, 200, 200, counter());
    const forward = flecks.filter((fleck) => fleck.vx > 0).length;
    expect(flecks).toHaveLength(200);
    expect(forward).toBeGreaterThan(130);
  });
  it("follows the angle it is given", () => {
    const flecks = spray(Math.PI / 2, 100, 200, counter());
    const down = flecks.filter((fleck) => fleck.vy > 0).length;
    expect(down).toBeGreaterThan(65);
  });
  it("keeps the back-splash slower than the forward spray", () => {
    const flecks = spray(0, 300, 200, counter());
    const forward = flecks.filter((fleck) => fleck.vx > 0).map((fleck) => Math.hypot(fleck.vx, fleck.vy));
    const back = flecks.filter((fleck) => fleck.vx < 0).map((fleck) => Math.hypot(fleck.vx, fleck.vy));
    const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;
    expect(mean(back)).toBeLessThan(mean(forward));
  });
});

describe("spray size", () => {
  it("makes bigger drops when asked", () => {
    const small = spray(0, 50, 200, counter()).reduce((sum, fleck) => sum + fleck.size, 0);
    const big = spray(0, 50, 200, counter(), 1.7).reduce((sum, fleck) => sum + fleck.size, 0);
    expect(big).toBeCloseTo(small * 1.7, 5);
  });
});

describe("bloodSpots", () => {
  it("lands the drops ahead of the wound, along the blow, within reach", () => {
    const spots = bloodSpots(0, 40, 60, counter());
    expect(spots).toHaveLength(40);
    for (const spot of spots) {
      expect(spot.dx).toBeGreaterThan(0);
      expect(Math.hypot(spot.dx, spot.dy)).toBeLessThanOrEqual(60);
      expect(spot.r).toBeGreaterThanOrEqual(3);
    }
  });
});
