import { expect, it } from "vitest";
import { handCookScore, cookGrade } from "./hand-cooking";
import { PLATE, chopBeats, plateOrder } from "./restaurant-cooking";

it("scores each round on its own seed, and missing rounds as nothing", () => {
  const seed = 1234;
  const prep = [...chopBeats(seed)];
  const plate = plateOrder(seed + 2).slice(0, PLATE.parts);
  expect(handCookScore("salad", { seed, rounds: [prep] })).toBeCloseTo(1 / 3, 1);
  expect(handCookScore("salad", { seed, rounds: [prep, [], plate] })).toBeGreaterThan(0.6);
  expect(handCookScore("salad", { seed, rounds: [] })).toBe(0);
});

it("grades hand cooking without promising an energy payout", () => {
  expect(cookGrade(0.64)).toBe("Keep practicing! You scored 64%.");
  expect(cookGrade(0.65)).toBe("Well done! You scored 65%.");
  expect(cookGrade(0.9)).toBe("Perfect! You scored 90%.");
});
