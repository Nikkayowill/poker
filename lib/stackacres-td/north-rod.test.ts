import { assert, describe, expect, it } from "vitest";
import { aimFrame, castAnims, netBundle, netHand, netSpread, rodOutFrame, tackleDepth } from "./fishing-cast";
import { northRodPixels, northRodPose } from "./north-rod";

const frames = new Set([
  Number(aimFrame("up")),
  Number(rodOutFrame("up")),
  ...castAnims().filter(anim => anim.key.endsWith("_up")).flatMap(anim => anim.frames),
]);

describe("north-facing tackle", () => {
  it("keeps the pole to the right of the head and the line on the painted tip", () => {
    for (const frame of frames) {
      const pose = northRodPose(frame);
      assert(pose);
      const pixels: { x: number; y: number }[] = [];
      northRodPixels(frame, (x, y) => pixels.push({ x, y }));
      expect(pixels).toContainEqual({ x: 6, y: pose.gripY });
      expect(pixels).toContainEqual(pose.tip);
      expect(pixels.filter(p => p.y <= -12 && p.x < 8), "frame " + frame).toEqual([]);
    }
  });

  it("puts both grips beside the hip and the near edge of the folded net in the hand", () => {
    const feet = { x: 100, y: 80 };
    const hand = netHand(feet, "up");
    expect(hand).toEqual({ x: 106, y: 73 });
    expect(northRodPose(aimFrame("up"))?.gripY).toBe(hand.y - feet.y);
    const bundle = netBundle(feet, "up");
    expect(bundle.y).toBe(hand.y);
    expect(bundle.x - hand.x).toBe(Math.round(16 * netSpread(0).x));
    expect(tackleDepth(feet.y, "up", 0.4)).toBeLessThan(feet.y);
    expect(tackleDepth(feet.y, "down", 0.4)).toBeGreaterThan(feet.y);
  });
});
