import { describe, expect, it } from "vitest";
import { chevrons, cracks, crouchPose, dizzyDots, dustBehind, dustRing, emberRate, ringDone, ringLook, risePose, seedAt, sleepPose, type Ring } from "./bossfx";

/** Numbers that walk through 0..1 so the tests do not depend on Math.random. */
function counter(): () => number {
  let n = 0;
  return () => {
    n += 1;
    return (n * 0.37) % 1;
  };
}

const ring = (over: Partial<Ring> = {}): Ring => ({ x: 0, y: 0, from: 10, to: 110, age: 0, life: 1, delay: 0, color: 0, width: 6, ...over });

describe("ringLook", () => {
  it("starts at its first radius and opens up to its last", () => {
    expect(ringLook(ring({ age: 0 }))?.radius).toBeCloseTo(10, 5);
    expect(ringLook(ring({ age: 0.999 }))?.radius).toBeCloseTo(110, 0);
  });
  it("spreads fast and slows down", () => {
    const early = ringLook(ring({ age: 0.2 }))!.radius - ringLook(ring({ age: 0.1 }))!.radius;
    const late = ringLook(ring({ age: 0.9 }))!.radius - ringLook(ring({ age: 0.8 }))!.radius;
    expect(early).toBeGreaterThan(late);
  });
  it("fades and thins as it goes, and never goes below one pixel wide", () => {
    const fresh = ringLook(ring({ age: 0.01 }))!;
    const old = ringLook(ring({ age: 0.95 }))!;
    expect(old.alpha).toBeLessThan(fresh.alpha);
    expect(old.width).toBeLessThan(fresh.width);
    expect(ringLook(ring({ age: 0.99, width: 1 }))!.width).toBeGreaterThanOrEqual(1);
  });
  it("waits out its delay, and is gone after its life", () => {
    expect(ringLook(ring({ age: 0.05, delay: 0.2 }))).toBeNull();
    expect(ringLook(ring({ age: 0.3, delay: 0.2 }))).not.toBeNull();
    expect(ringDone(ring({ age: 0.5, delay: 0.2 }))).toBe(false);
    expect(ringDone(ring({ age: 1.2, delay: 0.2 }))).toBe(true);
    expect(ringLook(ring({ age: 1.5 }))).toBeNull();
  });
});

describe("the poses", () => {
  it("crouches lower and wider as the lunge nears", () => {
    const early = crouchPose(0.2, 0, true);
    const late = crouchPose(1, 0, true);
    expect(late.y).toBeLessThan(early.y);
    expect(late.x).toBeGreaterThan(early.x);
    expect(crouchPose(0, 0, true)).toEqual({ x: 1, y: 1, dx: 0, dy: 0 });
  });
  it("shakes while crouching, unless motion is held back", () => {
    const moved = [0.1, 0.2, 0.3, 0.4].some((clock) => crouchPose(1, clock, false).dx !== 0);
    expect(moved).toBe(true);
    for (const clock of [0.1, 0.2, 0.3]) expect(crouchPose(1, clock, true).dx).toBeCloseTo(0, 5);
  });
  it("rises before a slam and stays on the ground when motion is held back", () => {
    expect(risePose(0, false).dy).toBeCloseTo(0, 5);
    expect(risePose(1, false).dy).toBeLessThan(-10);
    expect(risePose(1, true).dy).toBeCloseTo(0, 5);
  });
  it("breathes only a little, and two sleepers are out of step", () => {
    for (const clock of [0, 1, 2, 3]) expect(Math.abs(sleepPose(clock, 0).y - 1)).toBeLessThanOrEqual(0.026);
    expect(sleepPose(1, 0).y).not.toBe(sleepPose(1, 2).y);
  });
});

describe("cracks", () => {
  const reach = (segments: ReturnType<typeof cracks>) => Math.max(0, ...segments.flatMap((s) => [Math.hypot(s.x1, s.y1), Math.hypot(s.x2, s.y2)]));
  it("draws nothing before it starts, and never reaches past the radius", () => {
    expect(cracks(5, 8, 150, 0)).toEqual([]);
    expect(reach(cracks(5, 8, 150, 1))).toBeLessThanOrEqual(150);
  });
  it("is the same every time for the same seed and different for another", () => {
    expect(cracks(5, 8, 150, 1)).toEqual(cracks(5, 8, 150, 1));
    expect(cracks(5, 8, 150, 1)).not.toEqual(cracks(6, 8, 150, 1));
  });
  it("grows outward without changing shape", () => {
    const half = cracks(9, 6, 120, 0.5);
    const full = cracks(9, 6, 120, 1);
    expect(reach(half)).toBeLessThan(reach(full));
    // Every piece drawn at half is still where it was at full, except the last piece of each crack that stopped short.
    expect(half[0]).toEqual(full[0]);
  });
  it("makes the same cracks for the same spot", () => {
    expect(seedAt({ x: 100.2, y: 300.4 })).toBe(seedAt({ x: 100, y: 300 }));
    expect(seedAt({ x: 100, y: 300 })).not.toBe(seedAt({ x: 300, y: 100 }));
  });
});

describe("chevrons", () => {
  it("stay inside the lane and march toward its far end", () => {
    const now = chevrons(400, 0.3, 50, 120);
    const later = chevrons(400, 0.4, 50, 120);
    for (const at of now) {
      expect(at).toBeGreaterThanOrEqual(0);
      expect(at).toBeLessThan(400);
    }
    expect(later[0]).toBeGreaterThan(now[0]);
  });
  it("makes none for a lane with no length", () => {
    expect(chevrons(0, 1, 50, 100)).toEqual([]);
    expect(chevrons(100, 1, 0, 100)).toEqual([]);
  });
});

describe("dizzyDots", () => {
  it("circle the head on a flat ellipse, half of them in front", () => {
    const dots = dizzyDots(0.7, 4, 20);
    expect(dots).toHaveLength(4);
    for (const dot of dots) {
      expect(Math.abs(dot.x)).toBeLessThanOrEqual(20);
      expect(Math.abs(dot.y)).toBeLessThanOrEqual(7.01);
    }
    expect(dots.some((dot) => dot.front)).toBe(true);
    expect(dots.some((dot) => !dot.front)).toBe(true);
  });
});

describe("embers", () => {
  it("start when it is angry and come faster as it gets worse", () => {
    expect(emberRate(0)).toBe(0);
    expect(emberRate(1)).toBeGreaterThan(0);
    expect(emberRate(2)).toBeGreaterThan(emberRate(1));
  });
});

describe("dust", () => {
  it("is kicked up behind a runner, never ahead", () => {
    const specks = dustBehind(0, 100, 100, counter());
    expect(specks).toHaveLength(100);
    expect(specks.every((speck) => speck.vx < 0)).toBe(true);
  });
  it("goes all the way round a slam", () => {
    const specks = dustRing(24, 150, counter());
    expect(specks.some((speck) => speck.vx > 0)).toBe(true);
    expect(specks.some((speck) => speck.vx < 0)).toBe(true);
    expect(specks.some((speck) => speck.vy > 0)).toBe(true);
    expect(specks.some((speck) => speck.vy < 0)).toBe(true);
  });
  it("covers most of the ring in about half a second", () => {
    const specks = dustRing(40, 150, counter());
    const reached = specks.map((speck) => Math.hypot(speck.vx, speck.vy) * 0.5);
    expect(Math.max(...reached)).toBeGreaterThan(100);
    expect(Math.max(...reached)).toBeLessThan(150 * 1.1);
  });
});
