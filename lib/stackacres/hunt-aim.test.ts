import { describe, expect, it } from "vitest";
import {
  AIM_CLOSE_MS,
  AIM_LATE_GRACE_MS,
  AIM_TARGET_RADIUS,
  ASSIST_BAND_SCALE,
  BREATH_BASE_MS,
  MIN_AIM_MS,
  MIN_HOLD_MS,
  STEADY_FACTOR,
  WOBBLE_FACTOR,
  aimInputProblem,
  bandHalfWidth,
  baseRadiusAt,
  breathLeft,
  breathMsFor,
  isCleanShot,
  primeShare,
  resolveAim,
  ringRadiusAt,
  swayFactor,
  swayOffset,
  sweetSpotMs,
  type AimParams,
} from "./hunt-aim";

const PARAMS: AimParams = { species: "deer", level: 0, assist: false, seed: 1234 };

/** A steady hand: holds from well before the sweet spot, releases on it. */
function steadyRelease(params: AimParams) {
  const releaseMs = sweetSpotMs();
  return resolveAim(params, { releaseMs, holdStartMs: releaseMs - 1_400 });
}

describe("the closing ring", () => {
  it("closes at a constant speed, from the edge to the animal", () => {
    expect(baseRadiusAt(0)).toBe(1);
    expect(baseRadiusAt(AIM_CLOSE_MS / 2)).toBeCloseTo(0.5, 6);
    expect(baseRadiusAt(AIM_CLOSE_MS)).toBe(0);
    expect(baseRadiusAt(AIM_CLOSE_MS * 2)).toBe(0);
  });

  it("is centred on the sweet spot at the moment the sweet spot names", () => {
    expect(baseRadiusAt(sweetSpotMs())).toBeCloseTo(AIM_TARGET_RADIUS, 2);
  });
});

describe("swaying and breath", () => {
  it("sways fully before the breath is caught", () => {
    expect(swayFactor(1_000, null, 0)).toBe(1);
    expect(swayFactor(1_000, 2_000, 0)).toBe(1);
  });

  it("settles to the steady factor once the breath is held", () => {
    expect(swayFactor(2_000, 1_000, 0)).toBe(STEADY_FACTOR);
  });

  it("settles gradually, not at once", () => {
    const mid = swayFactor(1_150, 1_000, 0);
    expect(mid).toBeGreaterThan(STEADY_FACTOR);
    expect(mid).toBeLessThan(1);
  });

  it("wobbles worse than unheld once the breath runs out", () => {
    const spent = 1_000 + breathMsFor(0) + 5_000;
    expect(swayFactor(spent, 1_000, 0)).toBe(WOBBLE_FACTOR);
    expect(WOBBLE_FACTOR).toBeGreaterThan(1);
  });

  it("gives a longer breath to a more skilled hunter", () => {
    expect(breathMsFor(0)).toBe(BREATH_BASE_MS);
    expect(breathMsFor(10)).toBeGreaterThan(breathMsFor(0));
    expect(breathMsFor(99)).toBe(breathMsFor(10));
  });

  it("drains the breath bar while held and leaves it full when not", () => {
    expect(breathLeft(500, null, 0)).toBe(1);
    expect(breathLeft(1_000 + breathMsFor(0) / 2, 1_000, 0)).toBeCloseTo(0.5, 6);
    expect(breathLeft(1_000 + breathMsFor(0) * 3, 1_000, 0)).toBe(0);
  });

  it("sways less with a held breath than without it, at the same moment", () => {
    let held = 0;
    let free = 0;
    for (let ms = 2_000; ms < 3_000; ms += 25) {
      held = Math.max(held, Math.abs(swayOffset(PARAMS, ms, 1_000)));
      free = Math.max(free, Math.abs(swayOffset(PARAMS, ms, null)));
    }
    expect(held).toBeLessThan(free);
  });

  it("sways less for a more skilled hunter", () => {
    const peak = (level: number) => {
      let worst = 0;
      for (let ms = 0; ms < 3_000; ms += 20) worst = Math.max(worst, Math.abs(swayOffset({ ...PARAMS, level }, ms, null)));
      return worst;
    };
    expect(peak(10)).toBeLessThan(peak(0));
  });

  it("is deterministic from the seed, so a replay sees what the player saw", () => {
    expect(ringRadiusAt(PARAMS, 2_345, 1_000)).toBe(ringRadiusAt({ ...PARAMS }, 2_345, 1_000));
    expect(ringRadiusAt(PARAMS, 2_345, 1_000)).not.toBe(ringRadiusAt({ ...PARAMS, seed: 99 }, 2_345, 1_000));
  });
});

describe("the green band", () => {
  it("is wider for easier game, so the rare animal is the hard shot", () => {
    const half = (species: AimParams["species"]) => bandHalfWidth({ ...PARAMS, species });
    expect(half("rabbit")).toBeGreaterThan(half("deer"));
    expect(half("deer")).toBeGreaterThan(half("boar"));
  });

  it("widens a little with Hunting level and a lot in assist mode", () => {
    expect(bandHalfWidth({ ...PARAMS, level: 10 })).toBeGreaterThan(bandHalfWidth(PARAMS));
    expect(bandHalfWidth({ ...PARAMS, assist: true })).toBeCloseTo(bandHalfWidth(PARAMS) * ASSIST_BAND_SCALE, 6);
  });

  it("gives assist mode no prime cut and skill a bigger one", () => {
    expect(primeShare({ ...PARAMS, assist: true })).toBe(0);
    expect(primeShare({ ...PARAMS, level: 10 })).toBeGreaterThan(primeShare(PARAMS));
    expect(primeShare({ ...PARAMS, level: 10 })).toBeLessThanOrEqual(0.7);
  });
});

describe("resolveAim", () => {
  it("takes a clean shot for a steady release on the sweet spot", () => {
    const result = steadyRelease(PARAMS);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(isCleanShot(result.zone)).toBe(true);
      expect(result.quality).not.toBeNull();
    }
  });

  it("aborts a release that is too early, with no quality", () => {
    const result = resolveAim(PARAMS, { releaseMs: 1_200, holdStartMs: null });
    expect(result).toMatchObject({ ok: true, zone: "early", quality: null });
  });

  it("aborts a release that is too late", () => {
    const result = resolveAim(PARAMS, { releaseMs: AIM_CLOSE_MS - 100, holdStartMs: null });
    expect(result).toMatchObject({ ok: true, zone: "late", quality: null });
  });

  it("aborts a ring left to close", () => {
    const result = resolveAim(PARAMS, { releaseMs: AIM_CLOSE_MS + AIM_LATE_GRACE_MS + 100, holdStartMs: null });
    expect(result).toMatchObject({ ok: true, zone: "late", quality: null });
  });

  it("never calls an off-zone release clean", () => {
    for (let ms = MIN_AIM_MS; ms <= AIM_CLOSE_MS + AIM_LATE_GRACE_MS; ms += 10) {
      const result = resolveAim(PARAMS, { releaseMs: ms, holdStartMs: null });
      if (result.ok && (result.zone === "early" || result.zone === "late")) {
        expect(isCleanShot(result.zone)).toBe(false);
        expect(result.quality).toBeNull();
      }
    }
  });

  it("makes a held breath reliable and an unheld one a gamble, at the same moment", () => {
    // Releasing right on the sweet spot, across many sways: steady hands always land it, loose ones do not.
    let heldClean = 0;
    let looseClean = 0;
    const seeds = 300;
    for (let seed = 1; seed <= seeds; seed += 1) {
      const params = { ...PARAMS, seed };
      const releaseMs = sweetSpotMs();
      const held = resolveAim(params, { releaseMs, holdStartMs: releaseMs - 1_400 });
      const loose = resolveAim(params, { releaseMs, holdStartMs: null });
      if (held.ok && isCleanShot(held.zone)) heldClean += 1;
      if (loose.ok && isCleanShot(loose.zone)) looseClean += 1;
    }
    expect(heldClean).toBe(seeds);
    expect(looseClean).toBeLessThan(seeds);
  });

  it("gives a prime cut only for the heart of the band, and never in assist mode", () => {
    const prime = steadyRelease({ ...PARAMS, level: 10 });
    expect(prime.ok && prime.quality).toBe("prime");
    const assisted = steadyRelease({ ...PARAMS, assist: true });
    expect(assisted.ok && assisted.quality).not.toBe("prime");
  });

  it("is the same answer every time for the same input and seed", () => {
    expect(steadyRelease(PARAMS)).toEqual(steadyRelease(PARAMS));
  });
});

describe("aimInputProblem", () => {
  it("refuses a release before the ring has been open long enough", () => {
    expect(aimInputProblem({ releaseMs: MIN_AIM_MS - 1, holdStartMs: null })).toMatch(/too fast/);
  });

  it("refuses a release long after the ring closed", () => {
    expect(aimInputProblem({ releaseMs: AIM_CLOSE_MS + AIM_LATE_GRACE_MS + 5_000, holdStartMs: null })).toMatch(/too long/);
  });

  it("refuses a hold that starts before the ring opened or lasts a blink", () => {
    expect(aimInputProblem({ releaseMs: 2_000, holdStartMs: -5 })).toMatch(/hold/);
    expect(aimInputProblem({ releaseMs: 2_000, holdStartMs: 2_000 - MIN_HOLD_MS + 1 })).toMatch(/too short/);
  });

  it("refuses numbers that are not numbers", () => {
    expect(aimInputProblem({ releaseMs: Number.NaN, holdStartMs: null })).not.toBeNull();
    expect(aimInputProblem({ releaseMs: 2_000, holdStartMs: Number.NaN })).not.toBeNull();
  });

  it("passes a plain tap release and a plain hold", () => {
    expect(aimInputProblem({ releaseMs: 3_000, holdStartMs: null })).toBeNull();
    expect(aimInputProblem({ releaseMs: 3_000, holdStartMs: 1_500 })).toBeNull();
  });

  it("makes resolveAim refuse the same input", () => {
    const result = resolveAim(PARAMS, { releaseMs: 10, holdStartMs: null });
    expect(result.ok).toBe(false);
  });
});
