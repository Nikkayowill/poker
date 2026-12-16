import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { bakeFarmerSheet, bakePreview, decodePng, layerFilesFor, type BakeData, type RgbaImage } from "./bake";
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
const farmerFrames = (JSON.parse(readFileSync(join(ROOT, "public", "stackacres-td", "characters", "farmer.json"), "utf8")) as {
  frames: Record<string, { frame: { x: number; y: number } }>;
}).frames;

describe("bakeFarmerSheet", () => {
  it("bakes the default look byte for byte into the shipped farmer.png", async () => {
    const got = await bakeFarmerSheet(catalogue.defaultLook, catalogue, bake, loadLayer);
    expect(differing(got, await sharpRgba(farmerSheet))).toBe(0);
  });

  it("puts each frame where farmer.json says it is", () => {
    expect(bake.frames.length).toBe(Object.keys(farmerFrames).length);
    bake.frames.forEach(([x, y], index) => expect([x, y], `frame ${index}`).toEqual([farmerFrames[String(index)].frame.x, farmerFrames[String(index)].frame.y]));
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

describe("the wardrobe's layer sheets", () => {
  it("ship a sheet of the bake's size for every item in every colour it comes in", async () => {
    const files = new Set(readdirSync(join(WARDROBE, "layers")).map((f) => `layers/${f}`));
    for (const item of catalogue.items) {
      for (const colour of item.colours) {
        const look = { ...catalogue.defaultLook, picks: { ...catalogue.defaultLook.picks, [item.slot]: { item: item.id, colour } } };
        for (const file of layerFilesFor(look, catalogue, bake)) expect(files.has(file), file).toBe(true);
        const sheet = bake.layers[`${item.id}/${colour}`];
        const meta = await sharp(join(WARDROBE, sheet)).metadata();
        expect([meta.width, meta.height], sheet).toEqual([bake.width, bake.height]);
      }
    }
  });
});
