import { bakeFarmerSheet, decodePng, type BakeData, type RgbaImage } from "@/lib/stackacres/wardrobe/lpc/bake";
import { LPC_CATALOGUE, toLpcLook } from "@/lib/stackacres/wardrobe/lpc/convert";
import { farmerCell, fitFarmer, toGameSheet } from "@/lib/stackacres/wardrobe/lpc/game-sheet";
import type { FarmerLook } from "@/lib/stackacres/wardrobe/types";

const ROOT = "/stackacres-td/wardrobe/lpc/";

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
    const native = await bakeFarmerSheet(toLpcLook(request.look), LPC_CATALOGUE, bake, loadLayer);
    fitFarmer(native, bake, request.look.body);
    if (request.kind === "sheet") {
      const sheet = toGameSheet(native);
      scope.postMessage({ id: request.id, sheet }, [sheet.data.buffer]);
      return;
    }
    const frames = request.frames.map(frame => [frame, farmerCell(native, frame)] as const);
    scope.postMessage({ id: request.id, frames }, frames.map(([, frame]) => frame.data.buffer));
  })().catch((error: unknown) => {
    scope.postMessage({ id: request.id, error: error instanceof Error ? error.message : "wardrobe: bake failed" }, []);
  });
};
