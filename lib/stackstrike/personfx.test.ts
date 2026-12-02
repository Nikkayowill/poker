import { describe, expect, it } from "vitest";
import { STRIDE_PER_FRAME, WALK_FRAMES } from "./people";
import { arcPoints, blend, knifeLook, NEUTRAL, RECOIL_SECONDS, recoilLook, reelLook, REEL_SECONDS, rearLook, RISE_SECONDS, riseLook, shambleLook, slash, SNAP_SECONDS, snapLook, stepLook, stridesCrossed, swellLook, wedgePoints } from "./personfx";

const EAST = 0;
const WEST = Math.PI;
const SOUTH = Math.PI / 2;

describe("blend", () => {
  it("is neutral with nothing to blend", () => {
    expect(blend()).toEqual(NEUTRAL);
  });
  it("multiplies the stretches and fades and adds the shifts and tilts", () => {
    const out = blend({ x: 2, y: 1, dx: 1, dy: 0, tilt: 0.1, alpha: 0.5 }, { x: 1.5, y: 2, dx: 2, dy: 3, tilt: 0.2, alpha: 0.5 });
    expect(out.x).toBeCloseTo(3);
    expect(out.y).toBeCloseTo(2);
    expect(out.dx).toBeCloseTo(3);
    expect(out.dy).toBeCloseTo(3);
    expect(out.tilt).toBeCloseTo(0.3);
    expect(out.alpha).toBeCloseTo(0.25);
  });
});

describe("rearLook", () => {
  it("starts as it is and ends poised forward of where it stood", () => {
    expect(rearLook(0, EAST, 0)).toEqual(NEUTRAL);
    expect(rearLook(1, EAST, 0).dx).toBeGreaterThan(0);
  });
  it("draws back away from the target, then comes forward", () => {
    const back = rearLook(0.65, EAST, 0).dx;
    const forward = rearLook(1, EAST, 0).dx;
    expect(back).toBeLessThan(0);
    expect(forward).toBeGreaterThan(back);
  });
  it("goes the way of the target, whichever way that is", () => {
    expect(rearLook(0.6, WEST, 0).dx).toBeGreaterThan(0);
    expect(rearLook(0.6, SOUTH, 0).dy).toBeLessThan(0);
  });
  it("stands taller while it rears and flattens as it strikes", () => {
    expect(rearLook(0.65, EAST, 0).y).toBeGreaterThan(1);
    expect(rearLook(1, EAST, 0).y).toBeLessThan(rearLook(0.65, EAST, 0).y);
  });
  it("leans away from the target and over toward it when it strikes", () => {
    expect(rearLook(0.65, EAST, 0).tilt).toBeLessThan(0);
    expect(rearLook(1, EAST, 0).tilt).toBeGreaterThan(0);
    expect(rearLook(0.65, WEST, 0).tilt).toBeGreaterThan(0);
  });
  it("trembles while it holds", () => {
    const shakes = [0.01, 0.02, 0.03, 0.04].map((clock) => rearLook(0.5, SOUTH, clock).dx);
    expect(new Set(shakes).size).toBeGreaterThan(1);
  });
  it("is clamped outside 0 to 1", () => {
    expect(rearLook(-1, EAST, 0)).toEqual(rearLook(0, EAST, 0));
    expect(rearLook(5, EAST, 0)).toEqual(rearLook(1, EAST, 0));
  });
});

describe("snapLook", () => {
  it("is thrown furthest the moment the bite comes down and settles to nothing", () => {
    expect(snapLook(0, EAST, true).dx).toBeGreaterThan(snapLook(SNAP_SECONDS.hit / 2, EAST, true).dx);
    expect(snapLook(SNAP_SECONDS.hit, EAST, true)).toEqual(NEUTRAL);
  });
  it("throws a miss further and for longer than a hit, with a bigger stumble", () => {
    expect(snapLook(0, EAST, false).dx).toBeGreaterThan(snapLook(0, EAST, true).dx);
    expect(snapLook(SNAP_SECONDS.hit + 0.01, EAST, false)).not.toEqual(NEUTRAL);
    expect(Math.abs(snapLook(0, EAST, false).tilt)).toBeGreaterThan(Math.abs(snapLook(0, EAST, true).tilt));
  });
  it("is plain before it starts", () => {
    expect(snapLook(-0.1, EAST, true)).toEqual(NEUTRAL);
  });
});

describe("reelLook", () => {
  it("is plain when not reeling", () => {
    expect(reelLook(0, 1, 0)).toEqual(NEUTRAL);
  });
  it("sways, and sways less as it recovers", () => {
    const peak = (stagger: number) => Math.max(...Array.from({ length: 60 }, (_, n) => Math.abs(reelLook(stagger, n * 0.01, 0).tilt)));
    expect(peak(REEL_SECONDS)).toBeGreaterThan(0.1);
    expect(peak(0.05)).toBeLessThan(peak(REEL_SECONDS));
  });
  it("keeps a crowd out of step", () => {
    expect(reelLook(0.3, 0.2, 0).tilt).not.toBe(reelLook(0.3, 0.2, 2).tilt);
  });
});

describe("shambleLook", () => {
  it("is still when standing still", () => {
    expect(shambleLook("walker", 123, false)).toEqual(NEUTRAL);
  });
  it("rocks from side to side over a walk cycle", () => {
    const cycle = STRIDE_PER_FRAME * WALK_FRAMES;
    const tilts = [0.25, 0.75].map((share) => shambleLook("walker", cycle * share, true).tilt);
    expect(tilts[0]).toBeGreaterThan(0);
    expect(tilts[1]).toBeLessThan(0);
  });
  it("never sinks below its place, only bobs up", () => {
    for (let walked = 0; walked < 200; walked += 7) expect(shambleLook("runner", walked, true).dy).toBeLessThanOrEqual(0);
  });
  it("waddles a bloater more than it does the riot zombie", () => {
    const peak = (kind: string) => Math.max(...Array.from({ length: 90 }, (_, n) => Math.abs(shambleLook(kind, n * 2, true).tilt)));
    expect(peak("bloater")).toBeGreaterThan(peak("armored"));
  });
  it("leaves a kind it does not know alone", () => {
    expect(shambleLook("butcher", 40, true)).toEqual(NEUTRAL);
  });
});

describe("riseLook", () => {
  it("starts faded out and sunk, and ends as it is", () => {
    const start = riseLook(0);
    expect(start.alpha).toBe(0);
    expect(start.dy).toBeGreaterThan(0);
    expect(riseLook(RISE_SECONDS)).toEqual(NEUTRAL);
  });
  it("comes up steadily", () => {
    expect(riseLook(0.3).alpha).toBeGreaterThan(riseLook(0.1).alpha);
    expect(riseLook(0.3).dy).toBeLessThan(riseLook(0.1).dy);
  });
});

describe("swellLook", () => {
  it("swells harder when the player is near", () => {
    const peak = (near: number) => Math.max(...Array.from({ length: 200 }, (_, n) => swellLook(n * 0.02, 0, near).x));
    expect(peak(1)).toBeGreaterThan(peak(0));
    expect(peak(0)).toBeGreaterThan(1);
  });
});

describe("recoilLook", () => {
  it("throws the player the way the blow was going, then settles", () => {
    expect(recoilLook(0, EAST).dx).toBeGreaterThan(5);
    expect(recoilLook(0, WEST).dx).toBeLessThan(-5);
    expect(recoilLook(RECOIL_SECONDS, EAST)).toEqual(NEUTRAL);
    expect(recoilLook(0.1, EAST).dx).toBeLessThan(recoilLook(0, EAST).dx);
  });
});

describe("knifeLook", () => {
  it("lunges along the aim through the middle of the swing", () => {
    expect(knifeLook(0, EAST)).toEqual(NEUTRAL);
    expect(knifeLook(1, EAST)).toEqual(NEUTRAL);
    expect(knifeLook(0.5, EAST).dx).toBeGreaterThan(5);
    expect(knifeLook(0.5, SOUTH).dy).toBeGreaterThan(5);
    expect(knifeLook(0.5, WEST).dx).toBeLessThan(-5);
  });
});

describe("stepLook", () => {
  it("breathes a little when standing, never moving off its place", () => {
    for (const clock of [0, 0.7, 1.4, 2.1]) {
      const look = stepLook(0, false, clock);
      expect(Math.abs(look.y - 1)).toBeLessThanOrEqual(0.009);
      expect(look.dy).toBe(0);
    }
  });
  it("bobs up on each step while walking", () => {
    for (let walked = 0; walked < 150; walked += 5) expect(stepLook(walked, true, 0).dy).toBeLessThanOrEqual(0);
    expect(Math.min(...Array.from({ length: 80 }, (_, n) => stepLook(n * 2, true, 0).dy))).toBeLessThan(-1);
  });
});

describe("stridesCrossed", () => {
  it("counts the strides completed, none for standing still or going backwards", () => {
    expect(stridesCrossed(0, 5, 11)).toBe(0);
    expect(stridesCrossed(9, 12, 11)).toBe(1);
    expect(stridesCrossed(0, 34, 11)).toBe(3);
    expect(stridesCrossed(30, 30, 11)).toBe(0);
    expect(stridesCrossed(30, 20, 11)).toBe(0);
    expect(stridesCrossed(0, 100, 0)).toBe(0);
  });
});

describe("slash", () => {
  it("sweeps the whole cone from one side to the other", () => {
    const start = slash(EAST, 1, 1, 0);
    const end = slash(EAST, 1, 1, 1);
    expect(start.from).toBeCloseTo(-1);
    expect(start.now).toBeCloseTo(-1);
    expect(end.now).toBeCloseTo(1);
  });
  it("goes the other way round when it is told to", () => {
    expect(slash(EAST, 1, -1, 1).now).toBeCloseTo(-1);
    expect(slash(EAST, 1, -1, 0).from).toBeCloseTo(1);
  });
  it("sweeps fastest at the start and the trail fades out", () => {
    expect(slash(EAST, 1, 1, 0.2).now - slash(EAST, 1, 1, 0).now).toBeGreaterThan(slash(EAST, 1, 1, 1).now - slash(EAST, 1, 1, 0.8).now);
    expect(slash(EAST, 1, 1, 0).alpha).toBe(1);
    expect(slash(EAST, 1, 1, 1).alpha).toBe(0);
  });
});

describe("arcPoints and wedgePoints", () => {
  it("lies on the circle, from one end to the other", () => {
    const points = arcPoints({ x: 10, y: 20 }, 5, 0, Math.PI / 2, 4);
    expect(points).toHaveLength(5);
    expect(points[0].x).toBeCloseTo(15);
    expect(points[0].y).toBeCloseTo(20);
    expect(points[4].x).toBeCloseTo(10);
    expect(points[4].y).toBeCloseTo(25);
    for (const point of points) expect(Math.hypot(point.x - 10, point.y - 20)).toBeCloseTo(5);
  });
  it("makes a slice that starts at the middle and points the way it is told", () => {
    const slice = wedgePoints({ x: 0, y: 0 }, EAST, 30, 0.5, 6);
    expect(slice[0]).toEqual({ x: 0, y: 0 });
    expect(slice).toHaveLength(8);
    expect(slice.slice(1).every((point) => point.x > 0)).toBe(true);
    expect(Math.max(...slice.map((point) => Math.hypot(point.x, point.y)))).toBeCloseTo(30);
  });
});
