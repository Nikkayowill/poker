import { describe, expect, it } from "vitest";
import { MAX_FRAME_MS } from "./world";
import { seededRandom } from "./random";
import { FISH_SPECIES } from "./fishing";
import {
  FISH_MARKER_SPAN,
  GRACE_MS,
  START_PROGRESS,
  createFishingGaugeState,
  fishGaugeProfile,
  stepFishingGauge,
  type FishingGaugeState,
} from "./fishing-gauge";

const FRAME_MS = 16;

function playOut(
  state: FishingGaugeState,
  holdAt: (state: FishingGaugeState) => boolean,
  random: () => number,
  frames = 3_000,
): FishingGaugeState {
  let current = state;
  for (let i = 0; i < frames && current.phase === "playing"; i += 1) {
    current = stepFishingGauge(current, FRAME_MS, holdAt(current), random);
  }
  return current;
}

function chaseFish(state: FishingGaugeState): boolean {
  const barCentre = state.barPos + fishGaugeProfile(state.species).barSpan / 2;
  return barCentre < state.fishPos + FISH_MARKER_SPAN / 2;
}

describe("createFishingGaugeState", () => {
  it("refuses to drain through the opening grace, but still pays a hit", () => {
    const random = seededRandom(31);
    let missing = { ...createFishingGaugeState("catfish", random), barPos: 0, fishPos: 0.8 };
    for (let i = 0; i < 4; i += 1) missing = stepFishingGauge(missing, 100, false, random);
    expect(missing.elapsedMs).toBeLessThan(GRACE_MS);
    expect(missing.progress).toBe(START_PROGRESS);

    const before = missing.progress;
    for (let i = 0; i < 3; i += 1) missing = stepFishingGauge(missing, 100, false, random);
    expect(missing.elapsedMs).toBeGreaterThan(GRACE_MS);
    expect(missing.progress).toBeLessThan(before);
  });
});

describe("stepFishingGauge: the bar", () => {
  const random = seededRandom(21);

  it("stops at the ceiling without banking momentum for the fall", () => {
    let state = createFishingGaugeState("catfish", random);
    for (let i = 0; i < 400; i += 1) state = stepFishingGauge(state, FRAME_MS, true, random);
    const limit = 1 - fishGaugeProfile("catfish").barSpan;
    expect(state.barPos).toBeCloseTo(limit, 6);
    expect(state.barVel).toBeLessThanOrEqual(0);
  });
});

describe("stepFishingGauge: the outcome", () => {
  it("lands the fish for a player who keeps the bar on it", () => {
    const random = seededRandom(5);
    const finished = playOut(createFishingGaugeState("bluegill", random), chaseFish, random);
    expect(finished.phase).toBe("landed");
    expect(finished.progress).toBe(1);
    expect(finished.overlapMs).toBeGreaterThan(0);
  });

  it("loses the fish for a player who never presses", () => {
    const random = seededRandom(5);
    const finished = playOut(createFishingGaugeState("bluegill", random), () => false, random);
    expect(finished.phase).toBe("escaped");
    expect(finished.progress).toBe(0);
  });

  /**
   * Regression: a released net used to cover the lowest third of the water, so never touching the screen landed
   * 40% of bluegill.
   */
  it("never lands a fish for a player who never presses, at any difficulty", () => {
    for (const species of FISH_SPECIES) {
      for (let seed = 1; seed <= 60; seed += 1) {
        const random = seededRandom(seed);
        const finished = playOut(createFishingGaugeState(species, random), () => false, random);
        expect(finished.phase).toBe("escaped");
      }
    }
  });

  /** Regression: catfish once shipped at numbers that lost 83% of fights even with perfect tracking. */
  it("lands the rare fish for a player who tracks it properly", () => {
    let landed = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seededRandom(seed);
      const finished = playOut(createFishingGaugeState("catfish", random), chaseFish, random);
      if (finished.phase === "landed") landed += 1;
    }
    expect(landed).toBeGreaterThan(40);
  });

  it("clamps a long frame so a stalled tab cannot decide the fight", () => {
    const random = seededRandom(13);
    const base = { ...createFishingGaugeState("trout", random), barPos: 0, fishPos: 0.85 };
    const normal = stepFishingGauge(base, 100, false, random);
    const stalled = stepFishingGauge(base, 10_000, false, random);
    expect(normal.elapsedMs).toBe(100);
    expect(stalled.elapsedMs).toBe(MAX_FRAME_MS);
    expect(stalled.progress).toBeGreaterThan(0);
  });

  it("replays identically from the same seed", () => {
    const first = playOut(createFishingGaugeState("catfish", seededRandom(77)), chaseFish, seededRandom(77));
    const second = playOut(createFishingGaugeState("catfish", seededRandom(77)), chaseFish, seededRandom(77));
    expect(second).toEqual(first);
  });
});

describe("Fishing skill", () => {
  it("lands more of the same fish for a player of the same hands", () => {
    const rate = (level: number) => {
      let landed = 0;
      for (let seed = 1; seed <= 60; seed += 1) {
        const random = seededRandom(seed);
        const end = playOut(createFishingGaugeState("catfish", random, level), (state) => {
          const centre = state.barPos + state.barSpan / 2;
          return centre < state.fishPos + FISH_MARKER_SPAN / 2 - (Math.floor(state.elapsedMs / 180) % 2 === 0 ? 0.04 : -0.04);
        }, random);
        if (end.phase === "landed") landed += 1;
      }
      return landed;
    };
    expect(rate(10)).toBeGreaterThanOrEqual(rate(0));
  });
});
