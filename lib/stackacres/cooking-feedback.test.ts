import { expect, it } from "vitest";
import { roundNote } from "./cooking-feedback";
import { chopBeats, cookScore, finishPosition, finishTarget, FINISH, foldSides, plateOrder, SECONDARY, turnTimes } from "./restaurant-cooking";

const seed = 7;

it("counts the chops on the beat and the ones that cost points", () => {
  const beats = chopBeats(seed);
  expect(roundNote("prep", seed, beats, "stew")).toBe("6 of 6 on the beat.");
  const sloppy = [beats[0], beats[1], 10, 20];
  expect(roundNote("prep", seed, sloppy, "stew")).toBe("2 of 6 on the beat, 2 extra. Those cost points.");
  expect(roundNote("prep", seed, [], "stew")).toBe("0 of 6 on the beat.");
});

it("tells a fold the wrong way from a late one", () => {
  const right = chopBeats(seed).map((beat, i) => beat + foldSides(seed)[i] * SECONDARY);
  expect(roundNote("prep", seed, right, "bread")).toBe("6 of 6 on the beat.");
  const swapped = [chopBeats(seed)[0] + (1 - foldSides(seed)[0]) * SECONDARY, ...right.slice(1)];
  expect(roundNote("prep", seed, swapped, "bread")).toBe("5 of 6 on the beat, 1 the wrong way. Those cost points.");
  expect(cookScore("prep", seed, swapped, "bread")).toBeLessThan(cookScore("prep", seed, right, "bread"));
});

it("splits a cooking score into heat and turns, in the dish's own words", () => {
  const turns = turnTimes(seed).map((ms) => ms + SECONDARY);
  expect(roundNote("cook", seed, turns.slice(0, 2), "stew")).toMatch(/^In the green \d+% of the time\. Stirred 2 of 3 on cue\.$/);
  expect(roundNote("cook", seed, turns, "bread")).toContain("Rotated 3 of 3");
  expect(roundNote("cook", seed, [], "fish_fry")).toContain("Flipped 0 of 3");
});

it("says what the finishing touch did to the plate", () => {
  const order = plateOrder(seed);
  const hit = Array.from({ length: FINISH.lengthMs }, (_, ms) => ms).find((ms) => Math.abs(finishPosition(ms) - finishTarget(seed)) < FINISH.center / 2)!;
  expect(roundNote("plate", seed, order, "stew")).toBe("4 of 4 in order. You kept your score.");
  expect(roundNote("plate", seed, [...order, hit], "stew")).toBe("4 of 4 in order. The finish hit gold.");
  expect(roundNote("plate", seed, [...order, 0], "stew")).toBe("4 of 4 in order. The finish missed.");
  expect(roundNote("plate", seed, order.slice(0, 2), "stew")).toBe("2 of 4 in order. Time ran out.");
});
