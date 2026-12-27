import { describe, expect, it } from "vitest";
import { achievementCountersForEvent } from "./events";

describe("achievementCountersForEvent", () => {
  it("feeds a duel win into the duels_won counter", () => {
    expect(achievementCountersForEvent({ kind: "duel_won" })).toEqual([
      { metric: "duels_won", delta: 1 },
    ]);
  });

  it("feeds a completed puzzle into the puzzles_completed counter", () => {
    expect(achievementCountersForEvent({ kind: "puzzle_completed" })).toEqual([
      { metric: "puzzles_completed", delta: 1 },
    ]);
  });
});
