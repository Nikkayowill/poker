import { expect, it } from "vitest";
import { hashString, mulberry32 } from "./seeded-random";

// Puzzles, saved farms and bot names are all redrawn from their seed, so different numbers here change them.
it("keeps drawing the same numbers", () => {
  expect(hashString("sudoku:2026-01-01")).toBe(3261013732);
  const random = mulberry32(42);
  expect([random(), random(), random()]).toEqual([0.6011037519201636, 0.44829055899754167, 0.8524657934904099]);
});
