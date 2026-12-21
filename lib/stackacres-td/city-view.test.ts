import { describe, expect, it } from "vitest";
import { CityFrameBudget, cityResolution, inView } from "@/components/arcade/stackacres-td/city-view";

describe("city canvas", () => {
  it("keeps the follow view and integer art pixels as the backing resolution drops", () => {
    for (const [dpr, full] of [[3, 5], [3, 3], [2.625, 4], [2, 2], [1, 1]]) {
      for (const max of [Infinity, 2, 1]) {
        const size = cityResolution(dpr, full, max);
        expect(size.dpr).toBeLessThanOrEqual(Math.min(2, dpr));
        expect(size.dpr / size.zoom).toBeCloseTo(dpr / full);
        expect(Number.isInteger(size.zoom)).toBe(true);
        expect(size.zoom).toBeGreaterThanOrEqual(1);
        expect(size.zoom).toBeLessThanOrEqual(max);
      }
    }
  });

  it("tolerates isolated stalls and starts fresh after a visit or reduction", () => {
    const budget = new CityFrameBudget();
    const sample = (n: number, ms: number) => Array.from({ length: n }, () => budget.shouldReduce(ms)).filter(Boolean).length;
    expect(sample(1, 800)).toBe(0);
    expect(sample(59, 16.7)).toBe(0);
    expect(sample(59, 33)).toBe(0);
    budget.reset();
    expect(sample(60, 16.7)).toBe(0);
    expect(sample(60, 33)).toBe(1);
    expect(sample(60, 16.7)).toBe(0);
  });

  it("keeps partially visible roofs and trees even when their feet are out of view", () => {
    const view = { x: 120, y: 150, right: 260, bottom: 250 };
    expect(inView(view, 90, 240, 31, 80)).toBe(true);
    expect(inView(view, 90, 240, 29, 80)).toBe(false);
    expect(inView(view, 122, 251, 32, 60)).toBe(false);
    expect(inView(view, 261, 190, 16, 32)).toBe(false);
  });
});
