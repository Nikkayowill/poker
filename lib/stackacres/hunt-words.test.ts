import { describe, expect, it } from "vitest";
import { LOST_WORDS, woodsAreStill, lostPrimeCut, quarryGives } from "./hunt-words";

it("says how long the woods stay quiet", () => {
  expect(woodsAreStill(41_200)).toBe("The woods are still. Fresh tracks in about 45 seconds.");
  expect(woodsAreStill(900)).toContain("5 seconds");
  expect(woodsAreStill(60_000)).toContain("about a minute.");
  expect(woodsAreStill(4.2 * 60_000)).toContain("about 5 minutes.");
});

it("owns up to the short wait after every trail that ends without a shot", () => {
  for (const why of ["gone", "charged", "left"] as const) expect(LOST_WORDS[why]).toContain("will settle shortly");
});

describe("what an animal gives", () => {
  it("names the meat, the pelts, and what a heart shot changes", () => {
    expect(quarryGives("rabbit")).toBe("Gives 1 Game Meat.");
    expect(quarryGives("fox")).toBe("Gives 1 Clean Pelt.");
    expect(quarryGives("bear")).toBe("Gives 4 Game Meat and 2 Clean Pelts. A heart shot makes the meat Prime Venison.");
    expect(quarryGives("bear", true)).toContain("Prime Venison, but not with Easy aim on.");
    expect(quarryGives("rabbit", true)).toBe("Gives 1 Game Meat.");
  });

  it("says why a heart shot with Easy aim brought plain meat, and only then", () => {
    expect(lostPrimeCut("elk", "heart", true)).toBe("With Easy aim off, that shot brings Prime Venison.");
    expect(lostPrimeCut("elk", "heart", false)).toBeNull();
    expect(lostPrimeCut("elk", "lungs", true)).toBeNull();
    expect(lostPrimeCut("raccoon", "heart", true)).toBeNull();
  });
});
