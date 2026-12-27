import { describe, expect, it } from "vitest";
import {
  CAST_SWEEP_MS,
  besideBoats,
  castPowerAt,
  castSideFor,
  isCancellable,
  netHand,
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

describe("besideBoats", () => {
  it("drops the float in the water below a moored boat, and leaves any other spot alone", () => {
    expect(besideBoats("homestead", { x: 340, y: 90 })).toEqual({ x: 340, y: 106 });
    expect(besideBoats("homestead", { x: 300, y: 90 })).toEqual({ x: 300, y: 90 });
    expect(besideBoats("city", { x: 880, y: 950 })).toEqual({ x: 880, y: 968 });
    expect(besideBoats("nowhere", { x: 340, y: 90 })).toEqual({ x: 340, y: 90 });
  });
});

describe("throwing a net", () => {
  it("leaves the hand folded and opens before it splashes clear of boats", () => {
    expect(netHand({ x: 100, y: 20 }, "right")).toEqual({ x: 108, y: 10 });
    expect(netSpread(0).x).toBeLessThan(netSpread(0.5).x);
    expect(netSpread(1)).toEqual({ x: 1, y: 1 });
    expect(besideBoats("city", { x: 844, y: 945 }, 12)).toEqual({ x: 844, y: 980 });
  });
});
