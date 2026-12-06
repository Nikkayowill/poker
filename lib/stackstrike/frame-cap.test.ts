import { describe, expect, it } from "vitest";
import { frameLimitFor, medianGap } from "./frame-cap";

const hz = (rate: number) => 1000 / rate;

/** How often the game draws if it draws once the limit's time has passed, counted in whole refreshes. */
function drawnPerSecond(rate: number, limit: number): number {
  if (limit === 0) return rate;
  const interval = hz(rate);
  const wait = 1000 / limit;
  let sinceDraw = 0;
  let draws = 0;
  for (let i = 0; i < rate * 10; i += 1) {
    // A little jitter either way, as a real browser has.
    sinceDraw += interval + (i % 2 === 0 ? 0.15 : -0.15);
    if (sinceDraw >= wait) {
      draws += 1;
      sinceDraw = 0;
    }
  }
  return draws / 10;
}

describe("frameLimitFor", () => {
  it("leaves 60 Hz and slower screens alone", () => {
    expect(frameLimitFor(hz(60))).toBe(0);
    expect(frameLimitFor(hz(50))).toBe(0);
    expect(frameLimitFor(hz(30))).toBe(0);
  });

  it("gives no limit when the screen could not be measured", () => {
    expect(frameLimitFor(NaN)).toBe(0);
    expect(frameLimitFor(0)).toBe(0);
    expect(frameLimitFor(-4)).toBe(0);
  });

  it("draws on every other refresh at 120 and 144 Hz", () => {
    expect(drawnPerSecond(120, frameLimitFor(hz(120)))).toBeCloseTo(60, 0);
    expect(drawnPerSecond(144, frameLimitFor(hz(144)))).toBeCloseTo(72, 0);
  });

  it("keeps the rate between 48 and 90 on common gaming screens", () => {
    for (const rate of [90, 100, 120, 144, 165, 180, 240, 360]) {
      const drawn = drawnPerSecond(rate, frameLimitFor(hz(rate)));
      expect(drawn).toBeGreaterThanOrEqual(48);
      expect(drawn).toBeLessThanOrEqual(90);
    }
  });

  it("keeps every frame at 90 Hz, which is not worth halving", () => {
    expect(frameLimitFor(hz(90))).toBe(0);
  });

  it("does less work than the screen offers from 100 Hz up", () => {
    for (const rate of [100, 120, 144, 165, 240]) {
      expect(drawnPerSecond(rate, frameLimitFor(hz(rate)))).toBeLessThan(rate);
    }
  });
});

describe("medianGap", () => {
  it("is the middle gap, so one slow frame does not move it", () => {
    expect(medianGap([0, 7, 14, 21, 80, 87, 94])).toBeCloseTo(7, 5);
  });

  it("needs a few frames to say anything", () => {
    expect(medianGap([])).toBeNull();
    expect(medianGap([0, 7])).toBeNull();
  });
});
