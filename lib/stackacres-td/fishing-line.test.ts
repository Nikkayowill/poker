import { describe, expect, it } from "vitest";
import { SLACK_WAITING, createRope, distance, stepRope } from "./fishing-line";

const tip = { x: 100, y: 20 };
const float = { x: 40, y: 42 };

function settle(slack: number, steps = 240) {
  const rope = createRope(tip, float, distance(tip, float) * slack);
  for (let i = 0; i < steps; i++) stepRope(rope, tip, float, 16);
  return rope;
}

describe("the fishing line", () => {
  it("never stretches past the line that is out", () => {
    const rope = settle(SLACK_WAITING);
    let total = 0;
    for (let i = 1; i < rope.points.length; i++) total += distance(rope.points[i - 1], rope.points[i]);
    expect(total).toBeLessThanOrEqual(rope.length * 1.02);
  });

  it("survives a stalled frame without flinging the line", () => {
    const rope = settle(SLACK_WAITING);
    stepRope(rope, tip, float, 5000);
    for (const p of rope.points) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      expect(Math.abs(p.y - 30)).toBeLessThan(40);
    }
  });
});
