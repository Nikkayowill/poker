import { describe, expect, it } from "vitest";
import {
  AIM_CLOSE_MS,
  AIM_LATE_GRACE_MS,
  MIN_AIM_MS,
  MIN_HOLD_MS,
  WOBBLE_FACTOR,
  aimInputProblem,
  breathLeft,
  breathMsFor,
  isCleanShot,
  resolveAim,
  ringRadiusAt,
  swayFactor,
  swayOffset,
  sweetSpotMs,
  type AimParams,
} from "./hunt-aim";

const PARAMS: AimParams = { species: "deer", level: 0, assist: false, seed: 1234 };

function steadyRelease(params: AimParams) {
  const releaseMs = sweetSpotMs();
  return resolveAim(params, { releaseMs, holdStartMs: releaseMs - 1_400 });
}

describe("swaying and breath", () => {
  it("wobbles worse than unheld once the breath runs out", () => {
    const spent = 1_000 + breathMsFor(0) + 5_000;
    expect(swayFactor(spent, 1_000, 0)).toBe(WOBBLE_FACTOR);
    expect(WOBBLE_FACTOR).toBeGreaterThan(1);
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

  it("is deterministic from the seed, so a replay sees what the player saw", () => {
    expect(ringRadiusAt(PARAMS, 2_345, 1_000)).toBe(ringRadiusAt({ ...PARAMS }, 2_345, 1_000));
    expect(ringRadiusAt(PARAMS, 2_345, 1_000)).not.toBe(ringRadiusAt({ ...PARAMS, seed: 99 }, 2_345, 1_000));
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

  it("gives a prime cut only for the heart of the band, and never in assist mode", () => {
    const prime = steadyRelease({ ...PARAMS, level: 10 });
    expect(prime.ok && prime.quality).toBe("prime");
    const assisted = steadyRelease({ ...PARAMS, assist: true });
    expect(assisted.ok && assisted.quality).not.toBe("prime");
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
});
