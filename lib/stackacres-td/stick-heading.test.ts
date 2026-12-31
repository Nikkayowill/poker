import { describe, expect, it } from "vitest";
import { assistHeading, stickVector } from "./movement";

describe("the thumb stick's heading", () => {
  const degrees = (value: number) => (value * Math.PI) / 180;
  it("walks dead straight when the thumb is a little off a row or a column", () => {
    expect(stickVector(30, 4, 32)).toEqual({ x: 1, y: 0 });
    expect(stickVector(30, -4, 32)).toEqual({ x: 1, y: 0 });
    expect(stickVector(-3, 30, 32)).toEqual({ x: 0, y: 1 });
    expect(stickVector(-30, 5, 32)).toEqual({ x: -1, y: 0 });
    expect(stickVector(2, -30, 32)).toEqual({ x: 0, y: -1 });
  });
  it("holds a diagonal, and still stands inside the dead zone", () => {
    const diagonal = stickVector(20, 21, 32)!;
    expect(diagonal.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(diagonal.y).toBeCloseTo(Math.SQRT1_2, 6);
    expect(stickVector(3, 3, 32)).toBeNull();
  });
  it("leaves a deliberate angle in between, at full speed", () => {
    const push = stickVector(Math.cos(degrees(28)) * 30, Math.sin(degrees(28)) * 30, 32)!;
    expect(Math.hypot(push.x, push.y)).toBeCloseTo(1, 5);
    const heading = (Math.atan2(push.y, push.x) * 180) / Math.PI;
    expect(heading).toBeGreaterThan(15);
    expect(heading).toBeLessThan(39);
  });
  it("turns smoothly all the way round, never backwards and never by a jump", () => {
    let last = assistHeading(degrees(-180));
    for (let turn = -179.5; turn <= 180; turn += 0.5) {
      const now = assistHeading(degrees(turn));
      expect(now).toBeGreaterThanOrEqual(last - 1e-9);
      expect(now - last).toBeLessThan(degrees(1.2));
      last = now;
    }
    expect(assistHeading(degrees(180))).toBeCloseTo(Math.PI, 9);
  });
});
