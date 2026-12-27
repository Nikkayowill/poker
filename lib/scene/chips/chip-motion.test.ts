import { describe, expect, it } from "vitest";
import { FEEL_PUSH, FEEL_SETTLE, FEEL_THROW, flightDrift, MOTION, springCurve, sprayDurationMs } from "./chip-motion";
import { flightVariance } from "./chip-spec";

const FEELS = [FEEL_SETTLE, FEEL_THROW, FEEL_PUSH];

const LONGEST_FLIGHT_PX = 500;

describe("the spring curve", () => {
  it("terminates exactly, so the render loop can go back to sleep", () => {
    for (const feel of FEELS) {
      expect(springCurve(1, feel)).toBe(1);
      expect(springCurve(1.5, feel)).toBe(1);
      const residual = Math.abs(1 - springCurve(0.9999, feel));
      expect(residual * LONGEST_FLIGHT_PX).toBeLessThan(0.5);
    }
  });
});

describe("per-chip trajectory variation", () => {
  const variance = flightVariance(7);

  it("deviates in the middle and lands exactly where the layout said", () => {
    // A scattered trajectory is the goal; a scattered landing is a bug. The
    // layout has already decided where this chip goes.
    expect(flightDrift(0, variance).x).toBeCloseTo(0, 12);
    expect(flightDrift(0, variance).y).toBeCloseTo(0, 12);
    expect(flightDrift(1, variance).x).toBeCloseTo(0, 12);
    expect(flightDrift(1, variance).y).toBeCloseTo(0, 12);
    const middle = flightDrift(variance.driftPhase, variance);
    expect(Math.abs(middle.x)).toBeGreaterThan(0);
  });
});

describe("the timing table", () => {
  it("keeps the payout inside the next hand's delay", () => {
    expect(sprayDurationMs(12, MOTION.payout)).toBeLessThan(2800);
  });
});
