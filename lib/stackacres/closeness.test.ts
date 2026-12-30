import { describe, expect, it } from "vitest";
import { closenessLine, closenessOf, grewCloser, visitsShown } from "./closeness";
import { FRIENDSHIP_LADDER } from "./friendship";

describe("closeness", () => {
  it("steps at the same points as Beara's keepsakes", () => {
    for (const [i, rung] of FRIENDSHIP_LADDER.ivy.entries()) {
      expect(closenessOf(rung.points - 1)).toBe(i);
      expect(closenessOf(rung.points)).toBe(i + 1);
    }
  });

  it("says where they stand and what is left, in words", () => {
    expect(closenessLine("Luis", 8)).toBe("Luis is getting to know you. 1 more friendship point until you're friends.");
    expect(closenessLine("Luis", 9)).toBe("Luis thinks of you as a friend. 15 more friendship points until you're good friends.");
    expect(closenessLine("Luis", 200)).toBe("Luis thinks of you as family.");
  });

  it("notices only the gift that crossed the line", () => {
    expect(grewCloser("luis", "tomato", 9)).toBe(true);
    expect(grewCloser("luis", "tomato", 12)).toBe(false);
    expect(grewCloser("luis", "straw", 11)).toBe(false);
  });

  it("never credits more visits than the points prove", () => {
    expect([0, 1, 3, 4, 9].map(visitsShown)).toEqual([0, 1, 1, 2, 3]);
  });
});
