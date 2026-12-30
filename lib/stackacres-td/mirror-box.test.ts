import { describe, expect, it, vi } from "vitest";

// water-film.ts imports Phaser for its shader, which wants a browser. Only the box arithmetic is under test.
vi.mock("phaser", () => ({ default: {} }));

const { mirrorBox } = await import("@/components/arcade/stackacres-td/water-film");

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
