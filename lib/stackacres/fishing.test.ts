import { describe, expect, it } from "vitest";
import {
  CAST_FISH_WEIGHTS,
  PERFECT_CAST,
  castTier,
  pickCaughtFish,
} from "./fishing";

describe("radish bait", () => {
  it("picks from the baited odds only when baited", () => {
    expect(pickCaughtFish(() => 0.5, false, "mid")).toBe("bluegill");
    expect(pickCaughtFish(() => 0.5, true, "mid")).toBe("trout");
    expect(pickCaughtFish(() => 0.8, false, "mid")).toBe("trout");
    expect(pickCaughtFish(() => 0.8, true, "mid")).toBe("catfish");
    expect(pickCaughtFish(() => 0.29, true, "mid")).toBe("bluegill");
  });

  it("lands each fish at its baited rate over a fine sweep of rolls", () => {
    const counts = { bluegill: 0, trout: 0, catfish: 0 };
    for (let i = 0; i < 1000; i += 1) counts[pickCaughtFish(() => i / 1000, true, "mid")] += 1;
    expect(counts).toEqual({ bluegill: 300, trout: 450, catfish: 250 });
  });
});

describe("cast tiers", () => {
  it("sorts the power bar into short, mid, long and perfect", () => {
    expect(castTier(0)).toBe("short");
    expect(castTier(0.34)).toBe("short");
    expect(castTier(0.35)).toBe("mid");
    expect(castTier(0.74)).toBe("mid");
    expect(castTier(0.75)).toBe("long");
    expect(castTier(PERFECT_CAST - 0.001)).toBe("long");
    expect(castTier(PERFECT_CAST)).toBe("perfect");
    expect(castTier(1)).toBe("perfect");
  });

  it("finds rarer fish the farther out the cast lands, baited or not", () => {
    const order = ["short", "mid", "long", "perfect"] as const;
    for (const kind of ["plain", "bait"] as const) {
      for (let i = 1; i < order.length; i++) {
        expect(CAST_FISH_WEIGHTS[order[i]][kind].catfish).toBeGreaterThan(CAST_FISH_WEIGHTS[order[i - 1]][kind].catfish);
        expect(CAST_FISH_WEIGHTS[order[i]][kind].bluegill).toBeLessThan(CAST_FISH_WEIGHTS[order[i - 1]][kind].bluegill);
      }
    }
  });
});

