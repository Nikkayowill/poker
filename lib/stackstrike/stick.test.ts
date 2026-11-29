import { describe, expect, it } from "vitest";
import { OPERATORS, ENEMIES } from "./content";
import { STICK, stickMove } from "./stick";

describe("the move stick", () => {
  it("ignores a resting thumb", () => {
    expect(stickMove({ x: 0.05, y: 0.05 })).toEqual({ x: 0, y: 0 });
  });

  it("reaches full speed a little past halfway across the pad, in the direction pushed", () => {
    const move = stickMove({ x: 0, y: -STICK.full });
    expect(move.x).toBeCloseTo(0);
    expect(move.y).toBeCloseTo(-1);
    expect(Math.hypot(stickMove({ x: 0.9, y: 0.4 }).x, stickMove({ x: 0.9, y: 0.4 }).y)).toBeCloseTo(1);
  });

  it("keeps a light push slow, so there is still a walk", () => {
    const light = stickMove({ x: STICK.dead + 0.1, y: 0 });
    expect(light.x).toBeGreaterThan(0);
    expect(light.x).toBeLessThan(0.5);
  });

  it("outruns the fastest zombie with an ordinary push, not only a full one", () => {
    const runner = ENEMIES.runner.moveSpeed;
    const ordinary = stickMove({ x: 0.45, y: 0 }).x * OPERATORS.vanguard.moveSpeed;
    expect(ordinary).toBeGreaterThan(runner * 1.2);
  });
});
