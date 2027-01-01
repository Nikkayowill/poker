import { expect, it } from "vitest";
import { DEPTH_RANGE, includeBanks, shoreDepth } from "./water-depth";

function depths(rows: string[], scale = 1) {
  const input = rows.join("").split("").flatMap(c => [c === "." ? 127 : 128, 255, 0, 255]);
  return Array.from(shoreDepth(input, rows[0].length, rows.length, scale))
    .filter((_, i) => i % 4 === 0).map(value => Math.round(value * DEPTH_RANGE / 255 * 10) / 10);
}

it("follows both banks and islands including diagonal neighbours", () => {
  expect(depths([".~~~~~."])).toEqual([0, 0.9, 2.1, 3, 2.1, 0.9, 0]);
  expect(depths(["~~~", "~.~", "~~~"], 2)).toEqual([2.8, 2.1, 2.8, 2.1, 0, 2.1, 2.8, 2.1, 2.8]);
});

it("leaves open water deep at a map boundary and never wraps across rows", () => {
  expect(depths(["~~~"])).toEqual([48, 48, 48]);
  expect(depths(["~~.", "~~~"])[3]).toBeGreaterThan(2);
});

it("extends the film only over water-coloured pond pixels inside the cropped map", () => {
  const mask = new Uint8ClampedArray(16);
  const ground = new Uint8ClampedArray([60,163,178,255, 71,151,87,255, 60,163,178,255, 60,163,178,255]);
  includeBanks(mask, ground, { x: 2, y: 0, w: 4, h: 1 }, [[1, 0]], 2);
  expect([mask[0], mask[4], mask[8], mask[12]]).toEqual([255, 0, 0, 0]);
});
