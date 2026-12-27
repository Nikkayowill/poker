/** Bake the farmer's sheet for a look, in farmer.json's layout. */

import { blankImage, compositeOver, type RgbaImage } from "./bake-pixels";
import { colourAllowed } from "./look";
import { OPTIONAL_SLOTS, WARDROBE_SLOTS, type FarmerLook, type WardrobeCatalogue, type WardrobeSlot } from "./types";

export type { RgbaImage } from "./bake-pixels";
export { decodePng } from "./bake-png";

export interface BakeData {
  readonly version: number;
  readonly cell: number;
  readonly width: number;
  readonly height: number;
  readonly order: readonly WardrobeSlot[];
  readonly frames: readonly (readonly [number, number])[];
  readonly layers: Readonly<Record<string, string>>;
  readonly tools: string;
}

export type LayerLoader = (path: string) => Promise<RgbaImage>;

function fail(message: string): never {
  throw new Error(`wardrobe bake: ${message}`);
}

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
