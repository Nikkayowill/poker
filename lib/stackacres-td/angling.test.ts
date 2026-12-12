import { describe, expect, it } from "vitest";
import { ANGLE_BITE_MS, ANGLE_CAST_MS, ANGLE_REACH, ANGLE_REEL_MS, advanceAngling, startAngling, type Angling, type AnglingPhase } from "./angling";

const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

function run(a: Angling, until: number, random: () => number): AnglingPhase[] {
  const seen: AnglingPhase[] = [a.phase];
  for (let now = 0; now <= until; now += 50) {
    const next = advanceAngling(a, now, random);
    if (next.phase !== a.phase) seen.push(next.phase);
    a = next;
  }
  return seen;
}

describe("a townsperson's fishing", () => {
  it("casts, waits, and lands a fish when the bite is a hooked one", () => {
    const a = startAngling(0, seq(0.1, 0.5, 0.5));
    expect(a.hooked).toBe(true);
    const phases = run(a, 40_000, seq(0.5));
    expect(phases.slice(0, 6)).toEqual(["cast", "wait", "bite", "reel", "show", "rest"]);
    expect(phases[6]).toBe("cast");
  });

  it("loses the fish when the bite was not a hooked one, and never reels or shows it", () => {
    const a = startAngling(0, seq(0.9, 0.5, 0.5));
    expect(a.hooked).toBe(false);
    const phases = run(a, 12_000, seq(0.5)).slice(0, 5);
    expect(phases).toEqual(["cast", "wait", "bite", "lose", "rest"]);
  });

  it("holds each phase for its own time", () => {
    const a = startAngling(1000, seq(0.1, 0.5, 0.5));
    expect(a.until - a.since).toBe(ANGLE_CAST_MS);
    expect(advanceAngling(a, 1000 + ANGLE_CAST_MS - 1, seq(0.5)).phase).toBe("cast");
    const wait = advanceAngling(a, 1000 + ANGLE_CAST_MS, seq(0.5));
    expect(wait.phase).toBe("wait");
    expect(wait.since).toBe(1000 + ANGLE_CAST_MS);
    const bite = advanceAngling(wait, wait.until, seq(0.5));
    expect(bite.until - bite.since).toBe(ANGLE_BITE_MS);
    expect(advanceAngling(bite, bite.until, seq(0.5)).until - bite.until).toBe(ANGLE_REEL_MS);
  });

  it("lands the float within its reach, and catches about as often as it says", () => {
    let hooked = 0;
    let n = 0;
    let state = 12345;
    const random = () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
    for (let i = 0; i < 2000; i++) {
      const a = startAngling(0, random);
      expect(a.reach).toBeGreaterThanOrEqual(ANGLE_REACH[0]);
      expect(a.reach).toBeLessThanOrEqual(ANGLE_REACH[1]);
      n += 1;
      if (a.hooked) hooked += 1;
    }
    expect(hooked / n).toBeGreaterThan(0.5);
    expect(hooked / n).toBeLessThan(0.6);
  });
});
