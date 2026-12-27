import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { bakeFarmerSheet, bakePreview, decodePng, type BakeData, type RgbaImage } from "./bake";
import type { FarmerLook, WardrobeCatalogue } from "./types";

const ROOT = join(__dirname, "..", "..", "..");
const WARDROBE = join(ROOT, "public", "stackacres-td", "wardrobe");

const catalogue = JSON.parse(readFileSync(join(WARDROBE, "catalogue.json"), "utf8")) as WardrobeCatalogue;
const bake = JSON.parse(readFileSync(join(WARDROBE, "bake.json"), "utf8")) as BakeData;

const loadLayer = async (path: string): Promise<RgbaImage> => decodePng(new Uint8Array(readFileSync(join(WARDROBE, path))));

async function sharpRgba(path: string): Promise<RgbaImage> {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
}

function differing(a: RgbaImage, b: RgbaImage): number {
  expect([a.width, a.height]).toEqual([b.width, b.height]);
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2] || a.data[i + 3] !== b.data[i + 3]) n++;
  }
  return n;
}

const farmerSheet = join(ROOT, "public", "stackacres-td", "characters", "farmer.png");

describe("bakeFarmerSheet", () => {
  it("bakes the default look byte for byte into the shipped farmer.png", async () => {
    const got = await bakeFarmerSheet(catalogue.defaultLook, catalogue, bake, loadLayer);
    expect(differing(got, await sharpRgba(farmerSheet))).toBe(0);
  });

  it("previews just the frames asked for, matching the full bake", async () => {
    const look: FarmerLook = { ...catalogue.defaultLook, picks: { ...catalogue.defaultLook.picks, hat: { item: null, colour: null } } };
    const sheet = await bakeFarmerSheet(look, catalogue, bake, loadLayer);
    const frames = await bakePreview(look, catalogue, bake, loadLayer, [1, 5, 9, 13]);
    for (const [index, frame] of frames) {
      const [x, y] = bake.frames[index];
      for (let row = 0; row < bake.cell; row++) {
        const a = frame.data.subarray(row * bake.cell * 4, (row + 1) * bake.cell * 4);
        const start = ((y + row) * sheet.width + x) * 4;
        expect(Array.from(a)).toEqual(Array.from(sheet.data.subarray(start, start + bake.cell * 4)));
      }
    }
  });

  it("refuses a look the catalogue can't draw", async () => {
    const bad: FarmerLook[] = [
      { ...catalogue.defaultLook, picks: { ...catalogue.defaultLook.picks, hair: { item: "hair-short", colour: "cloth-red" } } },
      { ...catalogue.defaultLook, picks: { ...catalogue.defaultLook.picks, outfit: { item: null, colour: null } } },
      { ...catalogue.defaultLook, picks: { ...catalogue.defaultLook.picks, hat: { item: "crown", colour: "cloth-red" } } },
    ];
    for (const look of bad) await expect(bakeFarmerSheet(look, catalogue, bake, loadLayer)).rejects.toThrow(/wardrobe bake/);
  });
});

