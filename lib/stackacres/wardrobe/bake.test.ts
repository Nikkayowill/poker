import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import data from "@/public/stackacres-td/wardrobe/lpc/bake.json";
import atlas from "@/public/stackacres-td/characters/farmer.json";
import { WARDROBE_CATALOGUE } from "./catalogue";
import { normalizeLook, withBody, withItem } from "./look";
import { bakeFarmerSheet, decodePng, type BakeData } from "./lpc/bake";
import { toLpcLook, LPC_CATALOGUE } from "./lpc/convert";
import { farmerCell, fitFarmer, toGameSheet } from "./lpc/game-sheet";
import type { FarmerLook } from "./types";

const root = join(process.cwd(), "public", "stackacres-td");
const bake = data as unknown as BakeData;
const load = async (file: string) => decodePng(await readFile(join(root, "wardrobe", "lpc", file)));

async function render(look: FarmerLook) {
  const sheet = await bakeFarmerSheet(toLpcLook(look), LPC_CATALOGUE, bake, load);
  fitFarmer(sheet, bake, look.body);
  return sheet;
}

describe("LPC wardrobe", () => {
  it("reproduces the shipped default farmer sheet", async () => {
    const actual = toGameSheet(await render(WARDROBE_CATALOGUE.defaultLook));
    const expected = await sharp(join(root, "characters/farmer.png")).raw().toBuffer();
    expect(Buffer.from(actual.data).equals(expected)).toBe(true);
  });

  it("renders different adult builds in the same game atlas and mirror", async () => {
    const male = await render(WARDROBE_CATALOGUE.defaultLook);
    const femaleLook = withBody(WARDROBE_CATALOGUE.defaultLook, "female", WARDROBE_CATALOGUE);
    const style = WARDROBE_CATALOGUE.items.find(item => item.id === "legs_skirts_plain")!;
    const changed = withItem(femaleLook, "bottom", style);
    expect(normalizeLook(changed, WARDROBE_CATALOGUE, new Set())).toEqual(changed);
    const female = await render(changed);
    expect(Buffer.from(farmerCell(male, 1).data).equals(Buffer.from(farmerCell(female, 1).data))).toBe(false);
    const sheet = toGameSheet(female);
    expect([sheet.width, sheet.height]).toEqual([atlas.meta.size.w, atlas.meta.size.h]);
    for (const { frame } of Object.values(atlas.frames)) {
      let hasArt = false;
      for (let y = 18; y < 60 && !hasArt; y++) {
        for (let x = 18; x < 62; x++) {
          if (sheet.data[((frame.y + y) * sheet.width + frame.x + x) * 4 + 3]) hasArt = true;
        }
      }
      expect(hasArt, `Frame at ${frame.x}, ${frame.y}`).toBe(true);
    }
  });
});
