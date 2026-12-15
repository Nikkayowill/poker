import { describe, expect, it } from "vitest";
import { QUARRY_SPECIES } from "@/lib/stackacres/hunting";
import { quarryGrid, quarrySize } from "./quarry-sprites";

describe("quarry sprites", () => {
  for (const species of QUARRY_SPECIES) {
    it(`${species}: every row is the same width and the size adds the outline`, () => {
      const rows = quarryGrid(species);
      expect(new Set(rows.map((row) => row.length)).size).toBe(1);
      expect(quarrySize(species)).toEqual({ w: rows[0].length + 2, h: rows.length + 2 });
    });
  }

  it("draws the deer bigger than the rabbit, and the boar longer than it is tall", () => {
    expect(quarrySize("deer").w).toBeGreaterThan(quarrySize("rabbit").w);
    const boar = quarrySize("boar");
    expect(boar.w).toBeGreaterThan(boar.h);
  });
});
