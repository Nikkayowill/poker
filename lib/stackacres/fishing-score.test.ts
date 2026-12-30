import { describe, expect, it } from "vitest";
import { scoreCatch, startFishingRun } from "./fishing-score";

describe("a fishing run", () => {
  it("rewards accuracy, cast power, rarity and consecutive catches, with a double cap", () => {
    const fresh = startFishingRun();
    const first = scoreCatch(fresh, "perch", 0, 0.5);
    expect(first).toEqual({ catches: 1, gained: 150, score: 150, best: 150, accuracy: 0.5 });
    const next = scoreCatch(first, "trout", 1, 1);
    expect(next).toEqual({ catches: 2, gained: 420, score: 570, best: 570, accuracy: 1 });
    expect(scoreCatch({ ...next, catches: 10 }, "sturgeon", 1, 1).gained).toBe(1100);
    expect(startFishingRun(next.best)).toEqual({ ...fresh, best: 570 });
    expect(scoreCatch(startFishingRun(next.best), "perch", 0, 1).best).toBe(570);
    expect(startFishingRun(NaN)).toEqual(fresh);
  });
});
