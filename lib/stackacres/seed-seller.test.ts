import { describe, expect, it } from "vitest";
import { FIRST_VISIT_LINE, inSeason, seedSellerLine } from "./seed-seller";

const SPRING = 0;
const WINTER = 42;

describe("Cora's greeting", () => {
  it("teaches wheat until Ray's list is done, whatever the weather", () => {
    expect(seedSellerLine(["wheat", "carrot"], SPRING, false, true)).toBe(FIRST_VISIT_LINE);
  });

  it("then talks about tomorrow's rain", () => {
    expect(seedSellerLine(["wheat"], SPRING, true, true)).toContain("Rain's due tomorrow");
  });

  it("names a crop that suits the season, and never one that does not", () => {
    for (let day = SPRING; day < 14; day++) {
      const line = seedSellerLine(["wheat", "carrot", "eggplant"], day, true, false);
      expect(line).toMatch(/wheat|carrot/);
      expect(line).not.toContain("eggplant");
    }
  });

  it("points to a greenhouse when nothing suits the season", () => {
    expect(seedSellerLine(["corn", "tomato"], WINTER, true, false)).toContain("greenhouse");
  });
});

it("knows what suits each season", () => {
  expect(inSeason("wheat", WINTER)).toBe(true);
  expect(inSeason("tomato", WINTER)).toBe(false);
});
