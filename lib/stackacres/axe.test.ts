import { describe, expect, it } from "vitest";
import { AXE_LEVELS, STARTING_AXE_LEVEL, nextAxeLevel, swingsToFell } from "./axe";
import { WOOD_HITS_TO_FELL } from "./wood";

describe("the axe", () => {
  it("fells a Homestead tree in 3, 2 and then 1 swing", () => {
    expect(AXE_LEVELS.map((level) => swingsToFell(WOOD_HITS_TO_FELL, level))).toEqual([3, 2, 1]);
  });

  it("walks up one level at a time and stops at the top", () => {
    expect(nextAxeLevel(STARTING_AXE_LEVEL)).toBe(2);
    expect(nextAxeLevel(2)).toBe(3);
    expect(nextAxeLevel(3)).toBeNull();
  });
});
