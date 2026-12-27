import { describe, expect, it } from "vitest";
import { chipBreakdown } from "./chip-stack";

describe("the breakdown", () => {
  it("is greedy and largest-first, the way a dealer stacks one", () => {
    const units = chipBreakdown(131, 1, 50).map((unit) => unit.denomination);
    expect(units).toEqual([100, 25, 5, 1]);
  });

  it("still shows a chip for a pot under one big blind", () => {
    expect(chipBreakdown(3, 10, 50)).toHaveLength(1);
  });

  it("shows nothing for nothing, and nothing for nonsense", () => {
    expect(chipBreakdown(0, 10, 50)).toEqual([]);
    expect(chipBreakdown(-5, 10, 50)).toEqual([]);
    expect(chipBreakdown(100, 0, 50)).toEqual([]);
    expect(chipBreakdown(Number.NaN, 10, 50)).toEqual([]);
    expect(chipBreakdown(100, 10, 0)).toEqual([]);
  });
});
