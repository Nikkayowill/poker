import { describe, expect, it } from "vitest";
import {
  CAST_SWEEP_MS,
  clearOfBoats,
  castPowerAt,
  castSideFor,
  isCancellable,
  netPose,
  NET_RELEASE_FRAME,
  netSpread,
  type CastPhase,
} from "./fishing-cast";

describe("castSideFor", () => {
  it("turns toward the water, not toward the walk that got him there", () => {
    expect(castSideFor(232, 196)).toBe("left");
    expect(castSideFor(160, 240)).toBe("right");
  });
});

describe("isCancellable", () => {
  it("lets a player back out before the fish is on, and not after", () => {
    const cancellable: CastPhase[] = ["cast", "nibble"];
    const locked: CastPhase[] = ["aim", "tension", "landing", "show", "reel", "snap"];
    for (const phase of cancellable) expect(isCancellable(phase)).toBe(true);
    for (const phase of locked) expect(isCancellable(phase)).toBe(false);
  });
});

describe("the power bar", () => {
  it("fills over one sweep, empties over the next, and goes round again", () => {
    expect(castPowerAt(0)).toBe(0);
    expect(castPowerAt(CAST_SWEEP_MS / 2)).toBeCloseTo(0.5);
    expect(castPowerAt(CAST_SWEEP_MS)).toBe(1);
    expect(castPowerAt(CAST_SWEEP_MS * 1.5)).toBeCloseTo(0.5);
    expect(castPowerAt(CAST_SWEEP_MS * 2)).toBeCloseTo(0);
    expect(castPowerAt(CAST_SWEEP_MS * 2.25)).toBeCloseTo(0.25);
  });
});

describe("boat clearance", () => {
  it("checks the edges of each tool as well as the centre", () => {
    expect(clearOfBoats("homestead", { x: 340, y: 90 }, 3, 8, 3)).toBe(false);
    expect(clearOfBoats("homestead", { x: 300, y: 90 }, 3, 8, 3)).toBe(true);
    expect(clearOfBoats("city", { x: 880, y: 950 }, 3, 8, 3)).toBe(false);
    expect(clearOfBoats("nowhere", { x: 340, y: 90 }, 3, 8, 3)).toBe(true);
  });
});

describe("throwing a net", () => {
  it("leaves the hand folded and opens before it splashes clear of boats", () => {
    const { scale } = netPose({ x: 100, y: 20 }, "right", NET_RELEASE_FRAME);
    expect(netSpread(0, scale)).toEqual(scale);
    expect(netSpread(0.5, scale).x).toBeGreaterThan(scale.x);
    expect(netSpread(1, scale)).toEqual({ x: 1, y: 1 });
    expect(clearOfBoats("city", { x: 844, y: 945 }, 19, 14, 12)).toBe(false);
  });
});
