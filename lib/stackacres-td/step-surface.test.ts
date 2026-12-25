import { existsSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { STEP_SURFACES, surfaceOfColour, type StepSurface } from "./step-surface";

/** The surface of one map square, averaged off the ground picture the way the scene does it. */
async function underfoot(area: string, tx: number, ty: number): Promise<StepSurface> {
  const dir = `public/stackacres-td/areas/${area}`;
  const spec = JSON.parse(readFileSync(`${dir}/area.json`, "utf8")) as { width: number; indoor: boolean };
  const picture = sharp(`${dir}/ground-0.png`);
  const px = (await picture.metadata()).width! / spec.width;
  const { data } = await picture.extract({ left: tx * px, top: ty * px, width: px, height: px }).resize(1, 1, { kernel: "cubic" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return surfaceOfColour(data[0], data[1], data[2], spec.indoor);
}

describe("surfaceOfColour", () => {
  it("tells the four surfaces apart", () => {
    expect(surfaceOfColour(72, 152, 84, false)).toBe("grass");
    expect(surfaceOfColour(168, 140, 88, false)).toBe("dirt");
    expect(surfaceOfColour(168, 120, 80, true)).toBe("wood");
    expect(surfaceOfColour(216, 210, 200, false)).toBe("stone");
    expect(surfaceOfColour(0, 0, 0, false)).toBe("stone");
  });

  it("never hears grass indoors", () => {
    expect(surfaceOfColour(146, 192, 194, true)).toBe("stone"); // the grocery's blue-green tiles
    expect(surfaceOfColour(108, 72, 139, true)).toBe("wood"); // the farmhouse rug
  });

  it("reads the real maps", async () => {
    expect(await underfoot("city", 3, 3)).toBe("grass");
    expect(await underfoot("city", 40, 24)).toBe("stone");
    expect(await underfoot("roadside", 5, 5)).toBe("grass");
  });
});

describe("the recordings", () => {
  it("has six takes of every surface", () => {
    for (const surface of STEP_SURFACES)
      for (let take = 1; take <= 6; take++) expect(existsSync(`public/audio/stackacres/sfx/step-${surface}-${take}.mp3`)).toBe(true);
  });
});
