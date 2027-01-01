import { describe, expect, it } from "vitest";
import { assertPlayablePuzzle } from "./connections";
import { CONNECTIONS_WAGER_GROUPS, dealWagerBoard } from "./connections-wager-groups";

describe("the wagered board bank", () => {
  const groups = CONNECTIONS_WAGER_GROUPS.flat();

  it("never repeats a word, so any combination is playable", () => {
    const words = groups.flatMap((group) => group.members);
    expect(new Set(words).size).toBe(words.length);
    expect(groups.every((group) => group.members.length === 4)).toBe(true);
  });

  it("is large at every level", () => {
    expect(CONNECTIONS_WAGER_GROUPS).toHaveLength(4);
    for (const level of CONNECTIONS_WAGER_GROUPS) expect(level.length).toBeGreaterThanOrEqual(27);
  });

  it("deals a playable board from either end of the bank", () => {
    expect(() => assertPlayablePuzzle(dealWagerBoard(() => 0))).not.toThrow();
    expect(() => assertPlayablePuzzle(dealWagerBoard((max) => max - 1))).not.toThrow();
  });
});
