import { describe, expect, it, vi } from "vitest";

// water-film.ts imports Phaser for its shader, which wants a browser. Only the box arithmetic is under test.
vi.mock("phaser4", () => ({ default: {} }));

const { isWet, mirrorBox, visibleWater, wetMap } = await import("@/components/arcade/stackacres-td/water-film");

describe("the box the water's reflections are drawn into", () => {
  it("holds the reflections with room to spare", () => {
    const box = mirrorBox({ left: 1520, top: 138, right: 3400, bottom: 1375 }, 3584, 2688);
    expect(box.x).toBeLessThanOrEqual(1520 - 32);
    expect(box.y).toBeLessThanOrEqual(138 - 32);
    expect(box.x + box.w).toBeGreaterThanOrEqual(3400 + 32);
    expect(box.y + box.h).toBeGreaterThanOrEqual(1375 + 32);
  });

  it("is far smaller than the mask when the reflections sit in one part of it", () => {
    const box = mirrorBox({ left: 1520, top: 138, right: 3584, bottom: 1375 }, 3584, 2688);
    expect(box.w * box.h).toBeLessThan(3584 * 2688 * 0.35);
  });

  it("never reaches past the mask", () => {
    const box = mirrorBox({ left: -40, top: -10, right: 5000, bottom: 9000 }, 1280, 1856);
    expect(box).toEqual({ x: 0, y: 0, w: 1280, h: 1856 });
  });

  it("is always an even size at an even place, whatever the reflections' edges", () => {
    // Phaser makes a drawn-to picture an even size. An odd box was stretched to fill it, which moved the
    // reflections by a pixel across the river.
    for (const [left, right, top, bottom] of [[101, 952.5, 33, 77], [100.25, 1017, 0.5, 1855], [7, 8, 7, 8]]) {
      const box = mirrorBox({ left, top, right, bottom }, 1280, 1856);
      expect([box.x % 2, box.y % 2, box.w % 2, box.h % 2]).toEqual([0, 0, 0, 0]);
    }
  });
});


describe("a water mask kept as bits", () => {
  it("answers as its pixels did, and dry off the edge", () => {
    const width = 13;
    const height = 7;
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) pixels[i * 4] = [0, 127, 128, 255][(i * 7) % 4];
    const map = wetMap(pixels, width, height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) expect(isWet(map, x, y), `${x},${y}`).toBe(pixels[(y * width + x) * 4] > 127);
    for (const [x, y] of [[-1, 0], [0, -1], [width, 0], [0, height]]) expect(isWet(map, x, y)).toBe(false);
  });
});

describe("cropping the water shader to wet cells", () => {
  const water = { x: 24, y: 8, w: 135, h: 103 };
  const pixels = new Uint8ClampedArray(4 * water.w * water.h);
  for (const [x, y] of [[32, 31], [63, 32], [134, 102]]) pixels[4 * (y * water.w + x)] = 255;
  const map = wetMap(pixels, water.w, water.h);

  it("skips a dry view even inside the mask", () => {
    expect(visibleWater(map, water, { x: 95, y: 10, right: 146, bottom: 90 }, false)).toBeNull();
  });

  it("keeps both sides of a cell boundary and the same water above the dock", () => {
    const view = { x: 55.5, y: 39.5, right: 87.5, bottom: 40.5 };
    const crop = visibleWater(map, water, view, false);
    expect(crop).toEqual({ x: 31, y: 0, w: 34, h: 65 });
    const mirror = { ...view, y: -view.bottom, bottom: -view.y };
    expect(visibleWater(map, water, mirror, true)).toEqual(crop);
    expect(visibleWater(map, water, mirror, false)).toBeNull();
  });

  it("retains the last wet texel without extending past a partial cell", () => {
    const box = visibleWater(map, water, { x: 158.5, y: 110.5, right: 200, bottom: 200 }, false)!;
    expect(box.x + box.w).toBe(water.w);
    expect(box.y + box.h).toBe(water.h);
  });
});
