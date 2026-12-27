import { describe, expect, it } from "vitest";

import {
  bedIsWet,
  showsSeeds,
  SEEDS_UNTIL_PROGRESS,
} from "./soil-moisture";

describe("soil moisture", () => {
  it("a thirsty crop, a withered one and a bare bed all read dry", () => {
    expect(bedIsWet(null)).toBe(false);
    expect(bedIsWet({ state: "dry" })).toBe(false);
    expect(bedIsWet({ state: "mucked" })).toBe(false);
  });

  it("a growing crop, a ripe one and livestock read wet", () => {
    expect(bedIsWet({ state: "working" })).toBe(true);
    expect(bedIsWet({ state: "ready" })).toBe(true);
    expect(bedIsWet({ state: "hungry" })).toBe(true);
  });
});

describe("showsSeeds -- a planted square shows its seeds until the first green", () => {
  it("gives way to the sprout once the crop is a fifth grown", () => {
    expect(showsSeeds({ state: "working", progress: SEEDS_UNTIL_PROGRESS })).toBe(false);
    expect(showsSeeds({ state: "working", progress: 0.6 })).toBe(false);
  });

  it("keeps a crop that went thirsty part-way through growing a plant, not seed", () => {
    expect(showsSeeds({ state: "dry", progress: 0.6 })).toBe(false);
  });
});
