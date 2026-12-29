import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const AREAS = join(process.cwd(), "public/stackacres-td/areas");

/** Width and height out of a PNG's header. */
function pngSize(file: string): { w: number; h: number } {
  const head = readFileSync(file).subarray(16, 24);
  return { w: head.readUInt32BE(0), h: head.readUInt32BE(4) };
}

describe("water masks", () => {
  // The City's was once half as wide again as its box, which squashed the shimmer and washed it over the pier.
  it("are exactly their area's water box, at the exported scale", () => {
    const checked: string[] = [];
    for (const area of readdirSync(AREAS)) {
      const mask = join(AREAS, area, "water.png");
      if (!existsSync(mask)) continue;
      const { water } = JSON.parse(readFileSync(join(AREAS, area, "area.json"), "utf8")) as { water?: { w: number; h: number; scale?: number } | null };
      if (!water) continue;
      const scale = water.scale ?? 2;
      expect(scale).toBe(area === "city" ? 1 : 2);
      expect(pngSize(mask), area).toEqual({ w: water.w * scale, h: water.h * scale });
      checked.push(area);
    }
    expect(checked).toEqual(expect.arrayContaining(["city", "homestead"]));
  });
});
