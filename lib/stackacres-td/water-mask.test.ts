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
  it("are exactly their area's water box, two pixels to a map unit", () => {
    const checked: string[] = [];
    for (const area of readdirSync(AREAS)) {
      const mask = join(AREAS, area, "water.png");
      if (!existsSync(mask)) continue;
      const { water } = JSON.parse(readFileSync(join(AREAS, area, "area.json"), "utf8")) as { water?: { w: number; h: number } | null };
      if (!water) continue;
      expect(pngSize(mask), area).toEqual({ w: water.w * 2, h: water.h * 2 });
      checked.push(area);
    }
    expect(checked).toEqual(expect.arrayContaining(["city", "homestead"]));
  });
});
