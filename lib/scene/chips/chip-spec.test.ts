import { describe, expect, it } from "vitest";
import { chipMetrics, solveChipWorldRadius } from "./chip-spec";
import { CHIP_RADIUS } from "../scene-config";

const TILT_SIN = Math.sin((38 * Math.PI) / 180);

const REAL_SCALES = [12, 17, 24, 33, 44, 60, 90];

describe("solveChipWorldRadius", () => {
  it("hands the layout the same size the painter will draw", () => {
    // The bug this prevents: the painter clamps a phone's chips larger while
    // the layout still spaces columns by the unclamped radius, so the mound is
    // laid out for one chip and drawn with another, and its columns overlap.
    for (const scale of REAL_SCALES) {
      const radius = solveChipWorldRadius(CHIP_RADIUS, scale);
      expect(radius * scale).toBeCloseTo(chipMetrics(scale, TILT_SIN, radius).radiusPx, 6);
    }
  });
});
