import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import data from "@/public/stackacres-td/wardrobe/lpc/bake.json";
import atlas from "@/public/stackacres-td/characters/farmer.json";
import tips from "@/public/stackacres-td/wardrobe/lpc/rod-tips.json";
import { SPOUT } from "@/lib/stackacres-td/water-pour";
import { CAST_SIDES } from "@/lib/stackacres-td/fishing-cast";
import { WARDROBE_CATALOGUE } from "./catalogue";
import { normalizeLook, readWardrobe, withBody, withColour, withItem } from "./look";
import { bakeFarmerSheet, bakePreview, decodePng, type BakeData, type RgbaImage } from "./lpc/bake";
import { toLpcLook, LPC_CATALOGUE } from "./lpc/convert";
import { farmerCell, toGameSheet } from "./lpc/game-sheet";
import type { FarmerLook } from "./types";

const root = join(process.cwd(), "public", "stackacres-td");
const bake = data as unknown as BakeData;
const load = async (file: string) => decodePng(await readFile(join(root, "wardrobe", "lpc", file)));

async function render(look: FarmerLook) {
  return bakeFarmerSheet(toLpcLook(look), LPC_CATALOGUE, bake, load);
}

function checkToolAnchors(sheet: RgbaImage, look: FarmerLook) {
  const skin = toLpcLook(look).picks.skin.colour!;
  const knuckles = bake.ramps.body[bake.colourRamps[skin].ramp][5];
  const frames = Object.values(atlas.frames);
  function pixel(index: number, x: number, y: number) {
    const cell = frames[index].frame;
    const at = ((cell.y + 56 + y) * sheet.width + cell.x + 40 + x) * 4;
    return sheet.data.subarray(at, at + 4);
  }
  function painted(index: number, x: number, y: number) {
    return pixel(index, x, y)[3] > 0;
  }
  for (const [frame, tip] of Object.entries(tips)) {
    expect(painted(Number(frame), tip.x, tip.y), `Rod tip in frame ${frame}`).toBe(true);
  }
  for (const side of CAST_SIDES) {
    const profile = side === "left" || side === "right";
    const sign = side === "left" ? -1 : 1;
    for (const tool of ["axe", "hoe", "pick"]) {
      const { from } = atlas.meta.frameTags.find(t => t.name === `${tool}_${side}`)!;
      // At the apex both fists and the tool head clear the hat.
      const fists = profile ? [[4 * sign, -28], [-sign, -31]] : [[-3, -30], [3, -32]];
      for (const [dx, dy] of fists) {
        expect([...pixel(from + 2, dx, dy)], `${tool} grip facing ${side}`).toEqual([...knuckles, 255]);
      }
      expect(painted(from + 2, profile ? -11 * sign : 14, profile ? -37 : -36)).toBe(true);
      if (profile) {
        expect(painted(from + 4, sign * 19, tool === "axe" ? -10 : -4)).toBe(true);
        expect(pixel(from + 4, -5 * sign, -2)).toEqual(pixel(from + 2, -5 * sign, -2));
      }
    }
    const index = atlas.meta.frameTags.find(t => t.name === `water_${side}`)!.to;
    const { x, y } = SPOUT[side].at;
    expect(painted(index, x, y), `Spout facing ${side}`).toBe(true);
  }
}

describe("LPC wardrobe", () => {
  it("reproduces the shipped default farmer sheet", async () => {
    const actual = toGameSheet(await render(WARDROBE_CATALOGUE.defaultLook));
    checkToolAnchors(actual, WARDROBE_CATALOGUE.defaultLook);
    const expected = await sharp(join(root, "characters/farmer.png")).raw().toBuffer();
    expect(Buffer.from(actual.data).equals(expected)).toBe(true);
  });

  it("places each LPC pixel unchanged at the shared foot anchor", async () => {
    const sheet = await render(WARDROBE_CATALOGUE.defaultLook);
    const cell = farmerCell(sheet, 1);
    for (let y = 0; y < bake.frame; y++) {
      const source = (y * sheet.width + bake.frame) * 4;
      const target = ((y + 56 - bake.feet[1]) * cell.width + 40 - bake.feet[0]) * 4;
      expect(cell.data.slice(target, target + bake.frame * 4)).toEqual(sheet.data.slice(source, source + bake.frame * 4));
    }
  });

  it("draws four portraits from the saved colours and rejects invalid dyes and locked duplicates", async () => {
    const catalogue = WARDROBE_CATALOGUE;
    const original = catalogue.defaultLook;
    const dyed = withColour(withColour(original, "hair", "#8a32cc"), "eyes", "#013456");
    expect(normalizeLook(dyed, catalogue, new Set())).toEqual(dyed);
    expect(normalizeLook(withColour(dyed, "hair", "#invalid"), catalogue, new Set())).toBeNull();
    expect(catalogue.items.some(item => item.id === "hat_hood_cloth")).toBe(false);
    const glasses = catalogue.items.find(item => item.slot === "glasses")!;
    expect(normalizeLook(withColour(withItem(original, "glasses", glasses), "glasses", "#123456"), catalogue, new Set())).toBeNull();
    const mirror = (look: FarmerLook) => bakePreview(toLpcLook(look), LPC_CATALOGUE, bake, load);
    const before = await mirror(original);
    const after = await mirror(dyed);
    expect(after).toHaveLength(4);
    expect(after[0].portrait.data).not.toEqual(before[0].portrait.data);
    for (const { figure, portrait } of after) {
      expect([figure.width, figure.height, portrait.width, portrait.height]).toEqual([48, 48, 32, 32]);
      expect(portrait.data.some(byte => byte > 0)).toBe(true);
    }
  });

  it("reads preview IDs without losing a saved look or giving away the hood", () => {
    const catalogue = WARDROBE_CATALOGUE;
    const picks = {
      ...catalogue.defaultLook.picks,
      hair: { item: "hair_long_straight", colour: "hair:blue" },
      hat: { item: "hat_hood_cloth", colour: "cloth:red" },
    };
    const look = { body: "female", picks };
    const worn = readWardrobe({ look }, catalogue, new Set()).look;
    expect(worn.body).toBe("female");
    expect(worn.picks.hair).toEqual({ item: "hair-long", colour: "hair:blue" });
    expect(worn.picks.hat.item).not.toBe("hat-gas-mask");
    expect(normalizeLook(look, catalogue, new Set())).toBeNull();
    expect(normalizeLook(look, catalogue, new Set(["farmer:hat-gas-mask"]))?.picks.hat.item).toBe("hat-gas-mask");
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
    checkToolAnchors(sheet, changed);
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
