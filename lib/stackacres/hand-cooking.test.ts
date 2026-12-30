import { expect, it } from "vitest";
import { handCookScore, tasteEnergy, tasteNote } from "./hand-cooking";
import { PLATE, chopBeats, plateOrder } from "./restaurant-cooking";

it("pays a taste for good rounds and nothing for poor ones", () => {
  expect([0, 0.64, 0.65, 0.89, 0.9, 1].map(tasteEnergy)).toEqual([0, 0, 5, 5, 10, 10]);
});

it("scores each round on its own seed, and missing rounds as nothing", () => {
  const seed = 1234;
  const prep = [...chopBeats(seed)];
  const plate = plateOrder(seed + 2).slice(0, PLATE.parts);
  expect(handCookScore("salad", { seed, rounds: [prep] })).toBeCloseTo(1 / 3, 1);
  expect(handCookScore("salad", { seed, rounds: [prep, [], plate] })).toBeGreaterThan(0.6);
  expect(tasteEnergy(handCookScore("salad", { seed, rounds: [] }))).toBe(0);
});

it("says what was gained, never more than there was room for", () => {
  expect(tasteNote(0.95, 40)).toContain("10 energy");
  expect(tasteNote(0.95, 97)).toContain("3 energy");
  expect(tasteNote(0.95, 100)).toContain("too full");
  expect(tasteNote(0.5, 40)).toContain("Reach 65%");
});
