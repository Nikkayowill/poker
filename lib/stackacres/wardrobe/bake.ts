/**
 * Bake the farmer's sheet for a look, in farmer.json's layout. Every part the mirror offers ships as a sheet of
 * its own, laid out cell for cell like farmer.png (art/stackacres-td/limezu/characters.py writes them, with
 * bake.json), so a look is its parts stacked in the pack's layer order, skin up to hat, with the tools on top.
 * That is the exporter's own recipe, so the default look comes out byte-identical to
 * public/stackacres-td/characters/farmer.png.
 *
 * Pure: the browser worker (components/arcade/stackacres/wardrobe-bake.worker.ts) hands it a loader.
 */

import { blankImage, compositeOver, type RgbaImage } from "./bake-pixels";
import { colourAllowed } from "./look";
import { OPTIONAL_SLOTS, WARDROBE_SLOTS, type FarmerLook, type WardrobeCatalogue, type WardrobeSlot } from "./types";

export type { RgbaImage } from "./bake-pixels";
export { decodePng } from "./bake-png";

/** public/stackacres-td/wardrobe/bake.json. */
export interface BakeData {
  readonly version: number;
  /** One frame's cell, square. */
  readonly cell: number;
  /** The sheet's size, the same for every layer. */
  readonly width: number;
  readonly height: number;
  /** Slots bottom to top. */
  readonly order: readonly WardrobeSlot[];
  /** Each farmer frame's cell corner, by frame index. */
  readonly frames: readonly (readonly [number, number])[];
  /** `${item}/${colour}` to its sheet, relative to the wardrobe folder. */
  readonly layers: Readonly<Record<string, string>>;
  /** The tools sheet, drawn over every look. */
  readonly tools: string;
}

export type LayerLoader = (path: string) => Promise<RgbaImage>;

function fail(message: string): never {
  throw new Error(`wardrobe bake: ${message}`);
}

/** The sheets a look stacks, bottom to top, tools last. Throws on a look the catalogue can't draw. */
export function layerFilesFor(look: FarmerLook, catalogue: WardrobeCatalogue, bake: BakeData): string[] {
  const files: string[] = [];
  for (const slot of bake.order) {
    if (!WARDROBE_SLOTS.includes(slot)) fail(`unknown slot ${slot}`);
    const pick = look.picks[slot];
    if (!pick) fail(`no pick for ${slot}`);
    if (pick.item === null) {
      if (!OPTIONAL_SLOTS.includes(slot)) fail(`${slot} can't be empty`);
      continue;
    }
    const item = catalogue.items.find((candidate) => candidate.id === pick.item);
    if (!item || item.slot !== slot) fail(`no ${slot} item ${pick.item}`);
    if (!colourAllowed(item, pick.colour)) fail(`${item.id} doesn't come in ${String(pick.colour)}`);
    files.push(bake.layers[`${item.id}/${pick.colour}`] ?? fail(`no sheet for ${item.id} in ${pick.colour}`));
  }
  files.push(bake.tools);
  return files;
}

/** The whole sheet for a look. */
export async function bakeFarmerSheet(
  look: FarmerLook,
  catalogue: WardrobeCatalogue,
  bake: BakeData,
  loadLayer: LayerLoader,
): Promise<RgbaImage> {
  const layers = await Promise.all(layerFilesFor(look, catalogue, bake).map(loadLayer));
  const sheet = blankImage(bake.width, bake.height);
  for (const layer of layers) {
    if (layer.width !== bake.width || layer.height !== bake.height) fail("a layer sheet is the wrong size");
    compositeOver(sheet, layer, 0, 0, layer.width, layer.height, 0, 0);
  }
  return sheet;
}

/** Just some frames of a look, by farmer frame index, for the mirror's turning preview. */
export async function bakePreview(
  look: FarmerLook,
  catalogue: WardrobeCatalogue,
  bake: BakeData,
  loadLayer: LayerLoader,
  frames: readonly number[],
): Promise<Map<number, RgbaImage>> {
  for (const frame of frames) if (!Number.isInteger(frame) || !bake.frames[frame]) fail(`no frame ${frame}`);
  const layers = await Promise.all(layerFilesFor(look, catalogue, bake).map(loadLayer));
  const out = new Map<number, RgbaImage>();
  for (const frame of frames) {
    const [x, y] = bake.frames[frame];
    const image = blankImage(bake.cell, bake.cell);
    for (const layer of layers) compositeOver(image, layer, x, y, bake.cell, bake.cell, 0, 0);
    out.set(frame, image);
  }
  return out;
}
