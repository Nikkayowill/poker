import { expect, it } from "vitest";
import { LOST_WORDS, woodsAreStill } from "./hunt-words";

it("says how long the woods stay quiet", () => {
  expect(woodsAreStill(41_200)).toBe("The woods are still. Fresh tracks in about 45 seconds.");
  expect(woodsAreStill(900)).toContain("5 seconds");
  expect(woodsAreStill(60_000)).toContain("about a minute.");
  expect(woodsAreStill(4.2 * 60_000)).toContain("about 5 minutes.");
});

it("owns up to the quiet minute after every trail that ends without a shot", () => {
  for (const why of ["gone", "charged", "left"] as const) expect(LOST_WORDS[why]).toContain("a minute to settle");
});
