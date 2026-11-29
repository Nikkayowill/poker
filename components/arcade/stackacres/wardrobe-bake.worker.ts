/**
 * Where the farmer's sheet is baked (lib/stackacres/wardrobe/bake.ts), off the page's thread: a bake
 * is a few hundred milliseconds of pixel work, which on a phone would freeze the game on every save
 * and every slider tick. It loads and caches the bake data and the layer files itself.
 */

import { bakeFarmerSheet, bakePreview, decodePng, type BakeData, type RgbaImage } from "@/lib/stackacres/wardrobe/bake";
import { WARDROBE_CATALOGUE } from "@/lib/stackacres/wardrobe/catalogue";
import type { FarmerLook } from "@/lib/stackacres/wardrobe/types";

const ROOT = "/stackacres-td/wardrobe/";

export type BakeRequest =
  | { readonly id: number; readonly kind: "sheet"; readonly look: FarmerLook }
  | { readonly id: number; readonly kind: "preview"; readonly look: FarmerLook; readonly frames: readonly number[] };

export interface BakeReply {
  readonly id: number;
  readonly sheet?: RgbaImage;
  readonly frames?: readonly (readonly [number, RgbaImage])[];
  readonly error?: string;
}

interface WorkerScope {
  onmessage: ((event: MessageEvent<BakeRequest>) => void) | null;
  postMessage(message: BakeReply, transfer: Transferable[]): void;
}
const scope = self as unknown as WorkerScope;

let bakeData: Promise<BakeData> | null = null;
const layers = new Map<string, Promise<RgbaImage>>();

function loadBakeData(): Promise<BakeData> {
  bakeData ??= fetch(`${ROOT}bake.json`).then(async (response) => {
    if (!response.ok) throw new Error("wardrobe: bake data did not load");
    return (await response.json()) as BakeData;
  });
  bakeData.catch(() => {
    bakeData = null;
  });
  return bakeData;
}

function loadLayer(path: string): Promise<RgbaImage> {
  let layer = layers.get(path);
  if (!layer) {
    layer = fetch(`${ROOT}${path}`).then(async (response) => {
      if (!response.ok) throw new Error(`wardrobe: ${path} did not load`);
      return decodePng(new Uint8Array(await response.arrayBuffer()));
    });
    layer.catch(() => layers.delete(path));
    layers.set(path, layer);
  }
  return layer;
}

scope.onmessage = (event) => {
  const request = event.data;
  void (async () => {
    const bake = await loadBakeData();
    if (request.kind === "sheet") {
      const sheet = await bakeFarmerSheet(request.look, WARDROBE_CATALOGUE, bake, loadLayer);
      scope.postMessage({ id: request.id, sheet }, [sheet.data.buffer]);
      return;
    }
    const baked = await bakePreview(request.look, WARDROBE_CATALOGUE, bake, loadLayer, request.frames);
    const frames = [...baked.entries()];
    scope.postMessage({ id: request.id, frames }, frames.map(([, frame]) => frame.data.buffer));
  })().catch((error: unknown) => {
    scope.postMessage({ id: request.id, error: error instanceof Error ? error.message : "wardrobe: bake failed" }, []);
  });
};
