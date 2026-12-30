import { describe, expect, it, vi } from "vitest";

// water-film.ts imports Phaser for its shader, which wants a browser. Only the box arithmetic is under test.
vi.mock("phaser", () => ({ default: {} }));

const { isWet, mirrorBox, sampledSharp, wetMap } = await import("@/components/arcade/stackacres-td/water-film");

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

describe("whether a picture must be sent to the graphics card again to be sampled sharply", () => {
  const sharp = { minFilter: 0x2600, magFilter: 0x2600, wrapS: 0x812f, wrapT: 0x812f, isRenderTexture: false };

  it("need not be when it is already read by the pixel and held at its edges", () => {
    expect(sampledSharp(sharp)).toBe(true);
    expect(sampledSharp({ ...sharp, minFilter: 0x2601, isRenderTexture: true })).toBe(true);
  });

  it("must be when it is smoothed, or repeats as Phaser sets a power-of-two picture to", () => {
    for (const other of [{ minFilter: 0x2601 }, { magFilter: 0x2601 }, { wrapS: 0x2901 }, { wrapT: 0x2901 }]) {
      expect(sampledSharp({ ...sharp, ...other }), JSON.stringify(other)).toBe(false);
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
