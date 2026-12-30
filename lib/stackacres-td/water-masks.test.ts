import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const AREAS = path.join(process.cwd(), "public/stackacres-td/areas");
const MB = 1048576;

function pngSize(file: string): { width: number; height: number } {
  const header = readFileSync(file).subarray(0, 24);
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

const masks = readdirSync(AREAS)
  .filter((area) => existsSync(path.join(AREAS, area, "water.png")))
  .map((area) => {
    const spec = JSON.parse(readFileSync(path.join(AREAS, area, "area.json"), "utf8")) as { water?: { w: number; h: number } };
    return { area, water: spec.water, ...pngSize(path.join(AREAS, area, "water.png")) };
  });

describe("the water masks", () => {
  it("are stored no bigger than the water was drawn", () => {
    expect(masks.length).toBeGreaterThan(2);
    for (const mask of masks) {
      expect(mask.water, `${mask.area} has a water.png and no water in area.json`).toBeDefined();
      // The exports save the mask doubled to match the ground, every pixel four times over: the Homestead's was
      // 3,584 by 2,688 and 37 MB once unpacked. More than one pixel to a map unit means an export was run without
      // `python3 -I art/stackacres-td/limezu/shrink_water_masks.py .` after it.
      expect(mask.width, `${mask.area}/water.png is not shrunk: run shrink_water_masks.py`).toBeLessThanOrEqual(mask.water!.w);
      expect(mask.height, `${mask.area}/water.png is not shrunk: run shrink_water_masks.py`).toBeLessThanOrEqual(mask.water!.h);
    }
  });

  it("cover their water in the same proportions, so the shader reads the same place", () => {
    for (const mask of masks) {
      // The map reads the mask's scale off its width (water-film.ts); a mask squeezed one way only would be read wrong.
      expect(mask.width / mask.water!.w, mask.area).toBeCloseTo(mask.height / mask.water!.h, 10);
    }
  });

  it("stay small in memory, all together", () => {
    const unpacked = masks.reduce((sum, mask) => sum + mask.width * mask.height * 4, 0);
    // 57 MB before shrinking, 9 MB after, nearly all of it the city's, which really is drawn a pixel to a unit.
    expect(unpacked).toBeLessThan(12 * MB);
  });
});
