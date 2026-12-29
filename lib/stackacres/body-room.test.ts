import { describe, expect, it } from "vitest";
import { clearance, fourWay, inTheWay, lookToward, stepRound, type Body, type FourWay } from "./body-room";
import atlas from "@/public/stackacres-td/common/livestock.json";

const shape = { side: [20, 8], end: [10, 16] } as const;
const at = (x: number, y: number, fx = 1, fy = 0): Body => ({ x, y, facing: { x: fx, y: fy }, shape });
const open = () => true;

describe("room", () => {
  it("is wide for a body side on and long for one coming or going", () => {
    expect(clearance(at(0, 0), at(40, 0))).toBeCloseTo(1);
    expect(clearance(at(0, 0, 0, 1), at(20, 0, 0, 1))).toBeCloseTo(1);
    expect(clearance(at(0, 0, 0, 1), at(0, 32, 0, 1))).toBeCloseTo(1);
  });

  it("keeps a tall one further off in front of a small one than behind it", () => {
    const small = at(0, 0);
    const inFront = clearance(at(0, 24, 0, -1), small);
    const behind = clearance(at(0, -24, 0, 1), small);
    expect(inFront).toBeLessThan(1);
    expect(behind).toBeGreaterThan(1);
  });

  it("stops one walking into another, and never one walking out", () => {
    const other = at(30, 0);
    expect(inTheWay(at(0, 0), [other], 2, 0)).toBe(other);
    expect(inTheWay(at(0, 0), [other], -2, 0)).toBeNull();
  });

  it("goes round what it can and stands when it is hemmed in", () => {
    const step = stepRound(at(0, 0), [at(41, 3)], 2, 0, open, 1);
    expect(step).not.toBeNull();
    expect(step!.x).toBeGreaterThan(0);
    expect(step!.y).not.toBe(0);
    expect(stepRound(at(0, 0), [], 2, 0, () => false, 1)).toBeNull();
  });
});

describe("which way it is drawn", () => {
  it("keeps the drawing it has near a slant, and turns once it means it", () => {
    let held: FourWay = "right";
    for (const angle of [0.7, 0.85, 0.72, 0.88, 0.74]) held = fourWay(Math.cos(angle), Math.sin(angle), held);
    expect(held).toBe("right");
    expect(fourWay(Math.cos(1.2), Math.sin(1.2), held)).toBe("down");
    expect(fourWay(-1, 0.1, held)).toBe("left");
  });

  it("turns its head over a few frames, all the way round", () => {
    const facing = { x: 1, y: 0 };
    lookToward(facing, 0, 1, 0.016);
    expect(facing.x).toBeGreaterThan(0.9);
    for (let i = 0; i < 60; i++) lookToward(facing, -1, 0, 0.016);
    expect(facing.x).toBeCloseTo(-1, 1);
  });
});

describe("animals lying down", () => {
  const frames = atlas.frames as Record<string, { frame: { w: number; h: number } }>;
  // Every breed the farm draws one of its own animals as (components/arcade/stackacres-td/livestock.ts).
  it.each(["cow", "cow_caramel", "steer", "sheep", "sheep_yellow", "hog", "hen", "hen_white"])("has a %s drawn down on the grass and on its knees", (breed) => {
    const meta = (atlas.breeds as Record<string, { h: number; rest?: number }>)[breed];
    expect(meta.rest).toBeGreaterThan(0);
    for (const dir of ["left", "right"]) {
      expect(frames[`${breed}_kneel_${dir}_0`].frame.h).toBe(meta.h);
      for (let i = 0; i < meta.rest!; i++) expect(frames[`${breed}_rest_${dir}_${i}`].frame.h).toBe(meta.h);
    }
  });
});
