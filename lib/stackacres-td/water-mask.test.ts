import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const AREAS = join(process.cwd(), "public/stackacres-td/areas");
const MB = 1048576;

/** Width and height out of a PNG's header. */
function pngSize(file: string): { w: number; h: number } {
  const head = readFileSync(file).subarray(16, 24);
  return { w: head.readUInt32BE(0), h: head.readUInt32BE(4) };
}

const masks = readdirSync(AREAS).flatMap((area) => {
  const mask = join(AREAS, area, "water.png");
  if (!existsSync(mask)) return [];
  const { water } = JSON.parse(readFileSync(join(AREAS, area, "area.json"), "utf8")) as { water?: { w: number; h: number; scale?: number } | null };
  return water ? [{ area, water, ...pngSize(mask) }] : [];
});

describe("water masks", () => {
  // The City's was once half as wide again as its box, which squashed the shimmer and washed it over the pier.
  // A mask is stored shrunk by a whole number (shrink_water_masks.py), so the check is that it is its box at the
  // exported scale divided evenly, by the same number across and down. The shader reads a mask by where a point lies
  // across it, so a mask that keeps the box's shape is read exactly as the full-size one was.
  it("are exactly their area's water box at the exported scale, shrunk evenly", () => {
    expect(masks.map((mask) => mask.area)).toEqual(expect.arrayContaining(["city", "homestead"]));
    for (const { area, water, w, h } of masks) {
      const scale = water.scale ?? 2;
      expect(scale, area).toBe(area === "city" ? 1 : 2);
      const shrunkBy = (water.w * scale) / w;
      expect(Number.isInteger(shrunkBy), `${area}: ${w} does not divide ${water.w * scale}`).toBe(true);
      expect({ w: w * shrunkBy, h: h * shrunkBy }, area).toEqual({ w: water.w * scale, h: water.h * scale });
    }
  });

  it("are stored no bigger than the water was drawn", () => {
    for (const { area, water, w, h } of masks) {
      // The exports save the mask doubled to match the ground, every pixel many times over: the Homestead's was
      // 3,584 by 2,688 and 37 MB once unpacked. More than one pixel to a map unit means an export was run without
      // `python3 -I art/stackacres-td/limezu/shrink_water_masks.py .` after it.
      expect(w, `${area}/water.png is not shrunk: run shrink_water_masks.py`).toBeLessThanOrEqual(water.w);
      expect(h, `${area}/water.png is not shrunk: run shrink_water_masks.py`).toBeLessThanOrEqual(water.h);
    }
  });

  it("stay small in memory, all together", () => {
    const unpacked = masks.reduce((sum, { w, h }) => sum + w * h * 4, 0);
    // 57 MB before shrinking, 9 MB after, nearly all of it the city's, which really is drawn a pixel to a unit.
    expect(unpacked).toBeLessThan(12 * MB);
  });
});
