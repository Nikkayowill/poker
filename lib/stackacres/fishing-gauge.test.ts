import { describe, expect, it } from "vitest";
import { MAX_FRAME_MS } from "./world";
import { mulberry32 } from "@/lib/seeded-random";
import { FISH_SPECIES, fishRarity, type FishSpecies } from "./fishing";
import {
  FISH_GAUGE_PROFILES,
  FISH_MARKER_SPAN,
  GRACE_MS,
  START_PROGRESS,
  createFishingGaugeState,
  fishGaugeProfile,
  gaugeOverlap,
  gaugeAccuracy,
  netReady,
  pullNet,
  gaugeTension,
  stepFishingGauge,
  type FishingGaugeState,
} from "./fishing-gauge";

const FRAME_MS = 16;

/** Runs a whole fight with a caller-supplied controller, the way the scene's
 *  `update` does, and hands back the last state. */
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

/** A player who just keeps the bar under the fish. Bang-bang, not skilled. */
function chaseFish(state: FishingGaugeState): boolean {
  const barCentre = state.barPos + fishGaugeProfile(state.species).barSpan / 2;
  return barCentre < state.fishPos + FISH_MARKER_SPAN / 2;
}

describe("FISH_GAUGE_PROFILES", () => {

  /** How often a player who looks every 180ms and aims a little off lands it. */
  const landRate = (species: FishSpecies) => {
    let landed = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const random = mulberry32(seed);
      const hands = mulberry32(seed + 5_000);
      let hold = false;
      let nextLook = 0;
      const end = playOut(
        createFishingGaugeState(species, random),
        (state) => {
          if (state.elapsedMs >= nextLook) {
            nextLook = state.elapsedMs + 180;
            const ahead = state.barPos + state.barSpan / 2 + state.barVel * 0.2;
            hold = ahead < state.fishPos + FISH_MARKER_SPAN / 2 + (hands() - 0.5) * 0.12;
          }
          return hold;
        },
        random,
        6_000,
      );
      if (end.phase === "landed") landed += 1;
    }
    return landed / 200;
  };

  it("gets harder as the fish gets rarer, and every fish stays winnable", () => {
    const BAND = { common: [0.97, 1], uncommon: [0.75, 1], rare: [0.7, 0.98], legendary: [0.6, 0.9] } as const;
    for (const species of FISH_SPECIES) {
      const [low, high] = BAND[fishRarity(species)];
      const rate = landRate(species);
      expect(rate, species).toBeGreaterThanOrEqual(low);
      expect(rate, species).toBeLessThanOrEqual(high);
    }
  });

  it("shivers before every bolt", () => {
    const random = mulberry32(8);
    let state = createFishingGaugeState("marlin", random);
    let bolts = 0;
    for (let i = 0; i < 6_000; i += 1) {
      const next = stepFishingGauge({ ...state, phase: "playing", progress: 0.5 }, FRAME_MS, false, random);
      if (next.bolting && !state.bolting) {
        bolts += 1;
        expect(state.tellMs).toBeGreaterThan(0);
        expect(Math.abs(state.fishVel)).toBeLessThan(0.05);
      }
      state = next;
    }
    expect(bolts).toBeGreaterThan(3);
  });

  it("leaves every bar and the fish room on the track", () => {
    for (const species of FISH_SPECIES) {
      expect(FISH_GAUGE_PROFILES[species].barSpan).toBeLessThan(1);
      expect(FISH_GAUGE_PROFILES[species].barSpan).toBeGreaterThan(FISH_MARKER_SPAN);
    }
  });
});

describe("createFishingGaugeState", () => {
  it("opens with the fish already inside the net, and the meter part-filled", () => {
    const state = createFishingGaugeState("trout", mulberry32(7));
    expect(state.phase).toBe("playing");
    expect(state.barVel).toBe(0);
    expect(state.progress).toBe(START_PROGRESS);
    expect(state.elapsedMs).toBe(0);
    expect(state.overlapMs).toBe(0);
    // The opening frame IS the winning shape: a player who has never seen
    // this screen is shown the answer before the fish moves off it.
    expect(gaugeOverlap(state)).toBe(1);
  });

  it("opens fully covered for every species, however short its net", () => {
    for (const species of FISH_SPECIES) {
      const state = createFishingGaugeState(species, mulberry32(5));
      expect(gaugeOverlap(state)).toBe(1);
      expect(state.barPos).toBeGreaterThanOrEqual(0);
      expect(state.barPos).toBeLessThanOrEqual(1 - fishGaugeProfile(species).barSpan);
    }
  });

  it("refuses to drain through the opening grace, but still pays a hit", () => {
    const random = mulberry32(31);
    // Parked at the floor with the fish up the track: nothing but misses.
    let missing = { ...createFishingGaugeState("catfish", random), barPos: 0, fishPos: 0.8 };
    for (let i = 0; i < 4; i += 1) missing = stepFishingGauge(missing, 100, false, random);
    expect(missing.elapsedMs).toBeLessThan(GRACE_MS);
    expect(missing.progress).toBe(START_PROGRESS);

    // Past the window the same miss costs what it always did.
    const before = missing.progress;
    for (let i = 0; i < 3; i += 1) missing = stepFishingGauge(missing, 100, false, random);
    expect(missing.elapsedMs).toBeGreaterThan(GRACE_MS);
    expect(missing.progress).toBeLessThan(before);
  });

  it("starts the fish on the track and already heading somewhere", () => {
    const state = createFishingGaugeState("catfish", mulberry32(11));
    expect(state.fishPos).toBeGreaterThanOrEqual(0);
    expect(state.fishPos).toBeLessThanOrEqual(1 - FISH_MARKER_SPAN);
    expect(state.fishTarget).toBeGreaterThanOrEqual(0);
    expect(state.fishTarget).toBeLessThanOrEqual(1 - FISH_MARKER_SPAN);
    expect(state.restMs).toBeGreaterThan(0);
  });
});

describe("gaugeOverlap", () => {
  const base = createFishingGaugeState("bluegill", mulberry32(3));

  it("is 1 when the bar swallows the fish whole", () => {
    expect(gaugeOverlap({ ...base, barPos: 0.3, fishPos: 0.4 })).toBe(1);
  });

  it("is 0 when the bar is clear of the fish", () => {
    expect(gaugeOverlap({ ...base, barPos: 0, fishPos: 0.8 })).toBe(0);
    expect(gaugeOverlap({ ...base, barPos: 0.6, fishPos: 0 })).toBe(0);
  });

  it("is the covered fraction of the fish when they only half meet", () => {
    expect(gaugeOverlap({ ...base, barPos: 0.3, fishPos: 0.3 + base.barSpan - FISH_MARKER_SPAN / 2 })).toBeCloseTo(0.5, 5);
  });
});

describe("stepFishingGauge: the bar", () => {
  const random = mulberry32(21);

  it("climbs while held and falls once let go", () => {
    const start = createFishingGaugeState("bluegill", random);
    let held = start;
    for (let i = 0; i < 20; i += 1) held = stepFishingGauge(held, FRAME_MS, true, random);
    expect(held.barPos).toBeGreaterThan(start.barPos);
    expect(held.barVel).toBeGreaterThan(0);

    // Letting go kills the climb before it reverses it, so the fall is
    // measured against the peak the bar coasts to, not against the frame the
    // press ended on.
    let dropped = held;
    let peak = held.barPos;
    for (let i = 0; i < 40; i += 1) {
      dropped = stepFishingGauge(dropped, FRAME_MS, false, random);
      peak = Math.max(peak, dropped.barPos);
    }
    expect(dropped.barVel).toBeLessThan(0);
    expect(dropped.barPos).toBeLessThan(peak);

    // And it keeps falling until the net is clear of the water, which is a
    // whole net-length BELOW the well -- a released net catches nothing.
    for (let i = 0; i < 60; i += 1) dropped = stepFishingGauge(dropped, FRAME_MS, false, random);
    expect(dropped.barPos).toBe(-fishGaugeProfile("bluegill").barSpan);
    expect(gaugeOverlap(dropped)).toBe(0);
  });

  it("stops at the ceiling without banking momentum for the fall", () => {
    let state = createFishingGaugeState("catfish", random);
    for (let i = 0; i < 400; i += 1) state = stepFishingGauge(state, FRAME_MS, true, random);
    const limit = 1 - fishGaugeProfile("catfish").barSpan;
    expect(state.barPos).toBeCloseTo(limit, 6);
    expect(state.barVel).toBeLessThanOrEqual(0);
  });

  it("sinks a net length clear of the water and stops there", () => {
    let state = createFishingGaugeState("trout", random);
    for (let i = 0; i < 400; i += 1) state = stepFishingGauge(state, FRAME_MS, false, random);
    expect(state.barPos).toBe(-fishGaugeProfile("trout").barSpan);
    expect(state.barVel).toBeGreaterThanOrEqual(0);
    // Clear of the water means clear of the fish, wherever the fish is.
    expect(gaugeOverlap({ ...state, fishPos: 0 })).toBe(0);
  });
});

describe("stepFishingGauge: the fish", () => {
  it("stays on the track across a long fight", () => {
    const random = mulberry32(99);
    let state = createFishingGaugeState("catfish", random);
    for (let i = 0; i < 2_000; i += 1) {
      state = stepFishingGauge({ ...state, phase: "playing", progress: START_PROGRESS }, FRAME_MS, i % 30 < 15, random);
      expect(state.fishPos).toBeGreaterThanOrEqual(0);
      expect(state.fishPos).toBeLessThanOrEqual(1 - FISH_MARKER_SPAN);
    }
  });
});

describe("stepFishingGauge: the outcome", () => {
  it("lands the fish for a player who keeps the bar on it", () => {
    const random = mulberry32(5);
    const finished = playOut(createFishingGaugeState("bluegill", random), chaseFish, random);
    expect(finished.phase).toBe("landed");
    expect(finished.progress).toBe(1);
    expect(finished.overlapMs).toBeGreaterThan(0);
  });

  it("loses the fish for a player who never presses", () => {
    const random = mulberry32(5);
    const finished = playOut(createFishingGaugeState("bluegill", random), () => false, random);
    expect(finished.phase).toBe("escaped");
    expect(finished.progress).toBe(0);
  });

  it("gains on overlap and drains without it", () => {
    const random = mulberry32(31);
    const base = createFishingGaugeState("trout", random);
    const covering = stepFishingGauge({ ...base, barPos: 0.3, fishPos: 0.4 }, FRAME_MS, false, random);
    expect(covering.progress).toBeGreaterThan(START_PROGRESS);
    // Past the opening grace, or the miss below costs nothing by design.
    const missing = stepFishingGauge(
      { ...base, barPos: 0, fishPos: 0.85, elapsedMs: GRACE_MS },
      FRAME_MS,
      false,
      random,
    );
    expect(missing.progress).toBeLessThan(START_PROGRESS);
  });

  /**
   * The one that matters. A released net used to stop at the bottom of the
   * well and sit there covering the lowest third of the water, so a player
   * who never touched the screen landed 40% of bluegill -- the pond's
   * commonest fish, caught by doing nothing. The net sinks clear of the
   * water now (`BAR_SINK`), and this is what stops that coming back.
   */
  it("never lands a fish for a player who never presses, at any difficulty", () => {
    for (const species of FISH_SPECIES) {
      for (let seed = 1; seed <= 60; seed += 1) {
        const random = mulberry32(seed);
        const finished = playOut(createFishingGaugeState(species, random), () => false, random);
        expect(finished.phase).toBe("escaped");
      }
    }
  });

  /**
   * And the other side of it: the rare fish has to stay winnable. Catfish
   * shipped at a barSpan/fishSpeed pair that lost 83% of fights even for a
   * player tracking perfectly, which is not difficulty, it is a coin flip
   * with extra steps.
   */
  it("lands the rare fish for a player who tracks it properly", () => {
    let landed = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = mulberry32(seed);
      const finished = playOut(createFishingGaugeState("catfish", random), chaseFish, random);
      if (finished.phase === "landed") landed += 1;
    }
    expect(landed).toBeGreaterThan(40);
  });

  it("clamps a long frame so a stalled tab cannot decide the fight", () => {
    const random = mulberry32(13);
    const base = { ...createFishingGaugeState("trout", random), barPos: 0, fishPos: 0.85 };
    const normal = stepFishingGauge(base, 100, false, random);
    const stalled = stepFishingGauge(base, 10_000, false, random);
    expect(normal.elapsedMs).toBe(100);
    expect(stalled.elapsedMs).toBe(MAX_FRAME_MS);
    expect(stalled.progress).toBeGreaterThan(0);
  });

  it("leaves a finished fight alone", () => {
    const random = mulberry32(17);
    const landed: FishingGaugeState = { ...createFishingGaugeState("trout", random), phase: "landed", progress: 1 };
    expect(stepFishingGauge(landed, FRAME_MS, true, random)).toBe(landed);
    const escaped: FishingGaugeState = { ...createFishingGaugeState("trout", random), phase: "escaped", progress: 0 };
    expect(stepFishingGauge(escaped, FRAME_MS, true, random)).toBe(escaped);
  });

  it("ignores a zero-length frame", () => {
    const random = mulberry32(19);
    const base = createFishingGaugeState("trout", random);
    expect(stepFishingGauge(base, 0, true, random)).toBe(base);
  });

  it("replays identically from the same seed", () => {
    const first = playOut(createFishingGaugeState("catfish", mulberry32(77)), chaseFish, mulberry32(77));
    const second = playOut(createFishingGaugeState("catfish", mulberry32(77)), chaseFish, mulberry32(77));
    expect(second).toEqual(first);
  });
});

describe("gaugeTension", () => {
  it("is 0 at or above the starting meter and 1 at slack", () => {
    const base = createFishingGaugeState("bluegill", mulberry32(2));
    expect(gaugeTension({ ...base, progress: START_PROGRESS })).toBe(0);
    expect(gaugeTension({ ...base, progress: 0.9 })).toBe(0);
    expect(gaugeTension({ ...base, progress: 0 })).toBe(1);
    expect(gaugeTension({ ...base, progress: START_PROGRESS / 2 })).toBeCloseTo(0.5, 5);
  });
});

describe("Fishing skill", () => {
  it("lengthens the bar a little, species by species, and changes nothing else", () => {
    for (const species of FISH_SPECIES) {
      const plain = createFishingGaugeState(species, mulberry32(9));
      const skilled = createFishingGaugeState(species, mulberry32(9), 10);
      expect(plain.barSpan).toBe(fishGaugeProfile(species).barSpan);
      expect(skilled.barSpan).toBeGreaterThan(plain.barSpan);
      expect(skilled.barSpan - plain.barSpan).toBeLessThanOrEqual(0.08);
      expect(skilled.barSpan).toBeLessThan(1);
      expect(skilled.fishTarget).toBe(plain.fishTarget);
      expect(skilled.progress).toBe(plain.progress);
      expect(gaugeOverlap(skilled)).toBe(1);
    }
  });

  it("is a bar the level raised, never a fish that stops moving", () => {
    const plain = createFishingGaugeState("catfish", mulberry32(2));
    const skilled = createFishingGaugeState("catfish", mulberry32(2), 10);
    const a = stepFishingGauge(plain, FRAME_MS, false, mulberry32(4));
    const b = stepFishingGauge(skilled, FRAME_MS, false, mulberry32(4));
    expect(b.fishPos).toBe(a.fishPos);
  });

  it("lands more of the same fish for a player of the same hands", () => {
    const rate = (level: number) => {
      let landed = 0;
      for (let seed = 1; seed <= 60; seed += 1) {
        const random = mulberry32(seed);
        const end = playOut(createFishingGaugeState("catfish", random, level), (state) => {
          const centre = state.barPos + state.barSpan / 2;
          // A late, jittery reader: only looks every few frames.
          return centre < state.fishPos + FISH_MARKER_SPAN / 2 - (Math.floor(state.elapsedMs / 180) % 2 === 0 ? 0.04 : -0.04);
        }, random);
        if (end.phase === "landed") landed += 1;
      }
      return landed;
    };
    expect(rate(10)).toBeGreaterThanOrEqual(rate(0));
  });
});

describe("cast net", () => {
  it("requires an aimed release and reopens between pulls", () => {
    const rng = mulberry32(2);
    const start = createFishingGaugeState("perch", rng, 0, "net");
    expect(pullNet(start)).toBe(start);
    const miss = pullNet(stepFishingGauge(start, 16, true, rng));
    expect(miss.net).toMatchObject({ tries: 1, pulls: 0 });
    const hit = pullNet({ ...miss, barPos: 0.35, net: { ...miss.net!, heldMs: 200, resetMs: 0 } });
    expect(hit.progress).toBe(0.5);
    expect(gaugeAccuracy(hit)).toBe(0.5);
    expect(hit.bolting).toBe(true);
    expect(pullNet(hit)).toBe(hit);
    expect(netReady(stepFishingGauge(hit, 16, true, rng))).toBe(false);
    expect(pullNet(createFishingGaugeState("perch", rng)).net).toBeUndefined();
  });

  it("expires on idle or permanent hold for every fish", () => {
    for (const species of FISH_SPECIES) {
      for (const hold of [true, false]) {
        const rng = mulberry32(4);
        const start = createFishingGaugeState(species, rng, 0, "net");
        const end = playOut(start, () => hold, rng);
        expect(end.phase).toBe("escaped");
        expect(pullNet(end)).toBe(end);
      }
    }
  });

  it("can land every species by timing each lift", () => {
    for (const species of FISH_SPECIES) {
      const rng = mulberry32(99);
      let state = createFishingGaugeState(species, rng, 0, "net");
      for (let frame = 0; frame < 1500 && state.phase === "playing"; frame++) {
        const lifting = state.barPos <= state.fishPos + FISH_MARKER_SPAN / 2;
        state = stepFishingGauge(state, FRAME_MS, lifting, rng);
        if (netReady(state)) state = pullNet(state);
      }
      expect(state.phase, species).toBe("landed");
      expect(gaugeAccuracy(state)).toBe(1);
      expect(pullNet(state)).toBe(state);
    }
  });
});
