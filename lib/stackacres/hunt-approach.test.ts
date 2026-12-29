import { describe, expect, it } from "vitest";
import { approachOf, newBand } from "./hunt-band";
import { reviewArrow } from "./hunt-review";
import {
  AIM_WINDOW_MS, CALL_REACTION_MS, aimDeadline, arrowsProblem, driftFor, dropAt, flightMsFor, heartFor,
  quarryAt, quarryBeats, rangeFor, resolveArrows, swayAt, windFor, type ShotParams,
} from "./hunt-shot";
import { bearingOf, DIRECTIONS, trailWind } from "./hunt-wind";
import { QUARRY_SPECIES } from "./hunting";

const approach = { bearing: 4, facing: -1, opening: "walk" } as const;
const hunt: ShotParams = { species: "deer", weapon: "bow", seed: 23, stalk: 80, level: 2, assist: false, approach };
const first = { x: -200, y: 185, pressMs: 400, releaseMs: 1_150, callMs: 240 };

describe("from the trail into the clearing", () => {
  it("keeps the animal's first pose, facing and the direction of the approach", () => {
    const band = newBand({ species: "deer", spots: [{ x: 4, y: 90 }], seed: hunt.seed, tracks: [], now: 0, open: () => true }, () => 0.5);
    expect(band.wind).toEqual(trailWind(hunt.seed));
    const animal = band.animals[0];
    const farmer = { x: animal.x, y: animal.y - 60 };
    for (const facing of [-1, 1] as const) {
      for (const act of ["walk", "look", "graze"] as const) {
        const pick = approachOf({ ...animal, facing, act }, farmer);
        expect(pick).toEqual({ bearing: 4, opening: act, facing });
        const params = { ...hunt, approach: pick };
        const beats = quarryBeats(params);
        expect(quarryAt(params, beats, 0, null)).toMatchObject({ act, facing });
        if (act === "walk") expect((beats[0].x1 - beats[0].x0) * facing).toBeGreaterThan(0);
      }
    }
  });

  it("uses crosswind alone, reversing drift when the hunter circles to the opposite side", () => {
    for (let seed = 0; seed < 64; seed++) {
      const origin = { x: 0, y: 0 };
      const down = bearingOf(origin, trailWind(seed));
      for (const ms of [0, 500, 7_000]) {
        const across = Math.abs(windFor(seed, ms));
        expect(windFor(seed, ms, down)).toBe(0);
        expect(windFor(seed, ms, (down + 8) % DIRECTIONS)).toBe(0);
        expect(windFor(seed, ms, (down + 12) % DIRECTIONS)).toBeCloseTo(across);
        expect(windFor(seed, ms, (down + 4) % DIRECTIONS)).toBeCloseTo(-across);
        expect(driftFor({ ...hunt, seed, approach: { ...approach, bearing: down } }, ms)).toBe(0);
      }
    }
  });
});

describe("one whistle", () => {
  it.each(QUARRY_SPECIES)("stops a %s at its actual position and leaves from there", (species) => {
    const params = { ...hunt, species };
    const beats = quarryBeats(params);
    const call = 0;
    const stop = call + CALL_REACTION_MS;
    const end = aimDeadline(params, call);
    const sample = (ms: number) => quarryAt(params, beats, ms, null, call);
    expect(sample(stop - 1)).toEqual(quarryAt(params, beats, stop - 1, null));
    const { x, facing } = quarryAt(params, beats, stop, null);
    expect(sample(stop)).toMatchObject({ x, facing, act: "listen" });
    expect(sample(end)).toMatchObject({ x, facing, act: "listen" });
    expect(sample(end + 1).act).toBe("gone");
    expect((sample(end + 1).x - x) * facing).toBeGreaterThan(0);
  });

  it("does not extend the hunt or allow a shot still in flight to bring it back", () => {
    const end = aimDeadline(hunt, first.callMs);
    expect(aimDeadline(hunt, AIM_WINDOW_MS - 500)).toBe(AIM_WINDOW_MS);
    expect(aimDeadline({ ...hunt, species: "fox" }, 0)).toBeLessThan(aimDeadline({ ...hunt, species: "bear" }, 0));
    const late = { ...first, releaseMs: end - flightMsFor(hunt) + 1 };
    const arrows = [late, { ...first, callMs: undefined, releaseMs: end + 2_000 }];
    expect(resolveArrows(hunt, arrows)).toMatchObject({ zone: "miss", miss: "late" });
    const review = reviewArrow({ params: hunt, arrows }, 0);
    expect(review.whistle).toBe(review.start);
    expect(review.at(review.start).act).toBe("walk");
    expect(review.from.act).toBe("listen");
    expect(review.to.act).toBe("gone");
    expect(review.tip).toContain("whistle");
  });

  it.each(QUARRY_SPECIES)("replays a second chance from the stopped %s after a miss", (species) => {
    const p = { ...hunt, species };
    const flight = flightMsFor(p);
    const releaseMs = first.releaseMs + 1_550;
    const at = quarryAt(p, quarryBeats(p), releaseMs + flight, first.releaseMs + flight, first.callMs);
    const heart = heartFor(p);
    const sway = swayAt(p, releaseMs, 700);
    const arrows = [first, {
      pressMs: releaseMs - 700, releaseMs,
      x: at.x + heart.x * at.facing - driftFor(p, releaseMs) - sway.x,
      y: heart.y + dropAt(p.weapon, rangeFor(p)) - sway.y,
    }];
    expect(arrowsProblem(p, arrows)).toBeNull();
    const result = resolveArrows(p, arrows);
    expect(result.zone).toBe("prime");
    const review = reviewArrow({ params: p, arrows }, 1);
    expect(review.to.x).toBe(at.x);
    expect(review.impact.spot).toEqual(result.spot);
  });

  it("rejects impossible bearings, late, repeated and malformed calls", () => {
    expect(arrowsProblem(hunt, [{ ...first, callMs: 0 }])).toBeNull();
    for (const bearing of [16, -1, 0.5, NaN]) {
      expect(arrowsProblem({ ...hunt, approach: { ...approach, bearing } }, [first])).toMatch(/approach/);
    }
    for (const callMs of [-1, 0.4, Infinity, first.releaseMs + 1]) {
      expect(arrowsProblem(hunt, [{ ...first, callMs }])).toMatch(/whistle/);
    }
    expect(arrowsProblem(hunt, [first, { ...first, releaseMs: 3_000 }])).toMatch(/whistle/);
  });
});
