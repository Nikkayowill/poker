import { assert, describe, expect, it } from "vitest";
import atlas from "@/public/stackacres-td/characters/farmer.json";
import poses from "@/public/stackacres-td/wardrobe/lpc/frame-map.json";
import { FISH_AT_CHEST, heldOffset, LIFT_END_MS } from "./fish-catch";
import {
  aimFrame, CAST_RELEASE_FRAME, CAST_SIDES, castAnims, NET_RELEASE_FRAME, netPose, rodOutFrame, ROD_TIP, tackleDepth,
} from "./fishing-cast";
import { PULL_CATCH_MS, PULL_GRIP_MS, PULL_POP_MS, pullHands } from "./pull";
import { SWING_STRIKE_MS } from "./swing";

const frames = Object.values(atlas.frames);

function tag(name: string) {
  const tag = atlas.meta.frameTags.find(t => t.name === name);
  assert(tag, name);
  return tag;
}

describe("LPC farmer motion", () => {
  it.each(CAST_SIDES)("keeps the %s cast on the fishing poses through release and recovery", side => {
    const start = tag(`throw_${side}`).from;
    const anims = castAnims().filter(a => a.key.endsWith(`_${side}`));
    const swing = anims.find(a => a.key === `cast_${side}`)!.frames;
    expect(Number(aimFrame(side))).toBe(start);
    expect(swing[CAST_RELEASE_FRAME]).toBe(start + 5);
    expect(new Set(swing.map(i => poses[i])).size).toBeGreaterThanOrEqual(6);
    expect(poses[swing.at(-1)!]).toBe(poses[Number(rodOutFrame(side))]);
    for (const index of [start, ...anims.flatMap(a => a.frames)]) {
      expect(ROD_TIP[index], `Frame ${index}`).toBeDefined();
    }
  });

  it.each(CAST_SIDES)("uses the full %s stride and lands every swing on the impact cue", side => {
    const walk = tag(`walk_${side}`);
    expect(new Set(poses.slice(walk.from, walk.to + 1)).size).toBe(8);
    for (const tool of ["axe", "hoe", "pick"]) {
      const { from, to } = tag(`${tool}_${side}`);
      expect(frames.slice(from, from + 3).reduce((ms, f) => ms + f.duration, 0)).toBe(SWING_STRIKE_MS);
      expect(poses[from + 3]).not.toBe(poses[from + 2]);
      expect(poses[to]).not.toBe(poses[from + 3]);
    }
  });

  it.each(CAST_SIDES)("sows and gathers with the %s hand poses on the field cues", side => {
    const { from, to } = tag(`harvest_${side}`);
    const elapsed = (count: number) => frames.slice(from, from + count).reduce((ms, f) => ms + f.duration, 0);
    expect([elapsed(3), elapsed(5), elapsed(7)]).toEqual([PULL_GRIP_MS, PULL_POP_MS, PULL_CATCH_MS]);
    expect(poses[from + 7]).toBe(poses[tag(`net_${side}`).from]);
    expect(poses[to]).toBe(poses[from + 7]);
    const plant = tag(`plant_${side}`);
    expect(frames[plant.from].duration + frames[plant.from + 1].duration).toBe(SWING_STRIKE_MS);
    expect(poses[plant.from + 2]).not.toBe(poses[plant.from]);
    expect(pullHands({ x: 20, y: 40 }, side)).toEqual({ x: { left: 16, right: 24, up: 20, down: 20 }[side], y: 29 });
  });

  it("keeps the fish against the palms as the farmer straightens", () => {
    const { from, to } = tag("hold_down");
    expect(heldOffset(0)).toEqual(FISH_AT_CHEST);
    let ms = 0;
    for (const [i, frame] of frames.slice(from, to + 1).entries()) {
      expect(heldOffset(ms)).toEqual({ x: 0, y: -9 - i });
      expect(heldOffset(ms + frame.duration - 1)).toEqual(heldOffset(ms));
      ms += frame.duration;
    }
    expect(LIFT_END_MS).toBe(frames.slice(from, to).reduce((ms, f) => ms + f.duration, 0));
    expect(heldOffset(ms)).toEqual({ x: 0, y: -12 });
  });

  it.each(CAST_SIDES)("releases the %s net on the fourth pose after 340 ms", side => {
    const { from, to } = tag(`net_${side}`);
    expect(to - from).toBe(NET_RELEASE_FRAME);
    expect(new Set(poses.slice(from, to + 1)).size).toBe(4);
    expect(frames.slice(from, to).reduce((ms, f) => ms + f.duration, 0)).toBe(340);
    const feet = { x: 100, y: 80 };
    const start = netPose(feet, side);
    const { centre, hand, scale } = netPose(feet, side, NET_RELEASE_FRAME);
    expect(scale.x).toBeGreaterThan(start.scale.x);
    expect(Math.abs(hand.x - centre.x)).toBeLessThanOrEqual(Math.round(16 * scale.x));
    if (side === "left" || side === "right") {
      const sign = side === "left" ? -1 : 1;
      expect((centre.x - feet.x) * sign).toBeGreaterThan(8);
    } else {
      expect(centre.x).toBe(feet.x);
      expect(centre.y).toBeLessThan(start.centre.y);
    }
  });

  it("layers the net behind the farmer only when facing north", () => {
    const feet = { x: 100, y: 80 };
    expect(tackleDepth(feet.y, "up", 0.4)).toBeLessThan(feet.y);
    expect(tackleDepth(feet.y, "down", 0.4)).toBeGreaterThan(feet.y);
  });
});
