import { describe, expect, it } from "vitest";
import { secureRandom } from "./secure-random";

describe("secureRandom", () => {
  it("returns numbers in [0, 1)", () => {
    for (let index = 0; index < 5_000; index += 1) {
      const value = secureRandom();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("spreads across the range and does not repeat", () => {
    const values = Array.from({ length: 4_000 }, () => secureRandom());
    expect(new Set(values).size).toBe(values.length);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });
});
