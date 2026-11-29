"use client";

/**
 * Baking a look in the browser (lib/stackacres/wardrobe/bake.ts) for the map and the mirror's
 * preview. The pixel work runs in a worker (./wardrobe-bake.worker.ts) so the game never stalls on
 * it; this file hands it looks and turns what comes back into images.
 */

import type { RgbaImage } from "@/lib/stackacres/wardrobe/bake";
import { lookKey } from "@/lib/stackacres/wardrobe/look";
import type { FarmerLook } from "@/lib/stackacres/wardrobe/types";
import type { BakeReply, BakeRequest } from "./wardrobe-bake.worker";

/** farmer.json's standing frames, in the preview's turn order: front, left, back, right. */
const PREVIEW_FRAMES = [1, 9, 5, 13] as const;

const sheets = new Map<string, Promise<HTMLImageElement>>();
/** Any colour can be picked, so only the latest few sheets are kept. */
const MAX_SHEETS = 6;

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (reply: BakeReply) => void; reject: (error: Error) => void }>();

function failAll(message: string) {
  for (const { reject } of pending.values()) reject(new Error(message));
  pending.clear();
  worker?.terminate();
  worker = null;
}

function bakeWorker(): Worker {
  if (worker) return worker;
  const made = new Worker(new URL("./wardrobe-bake.worker.ts", import.meta.url), { type: "module" });
  made.onmessage = (event: MessageEvent<BakeReply>) => {
    const waiting = pending.get(event.data.id);
    if (!waiting) return;
    pending.delete(event.data.id);
    if (event.data.error !== undefined) waiting.reject(new Error(event.data.error));
    else waiting.resolve(event.data);
  };
  made.onerror = () => failAll("wardrobe: the bake worker stopped");
  worker = made;
  return made;
}

function ask(request: DistributiveOmit<BakeRequest, "id">): Promise<BakeReply> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    bakeWorker().postMessage({ ...request, id });
  });
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

function toCanvas(image: RgbaImage): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  // Every pixel of a baked frame is fully opaque or fully clear, so this is lossless.
  canvas.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
  return canvas;
}

/** The whole sheet for a look, as an image Phaser can take as an atlas. Cached per look. */
export function bakeLookImage(look: FarmerLook): Promise<HTMLImageElement> {
  const key = lookKey(look);
  let sheet = sheets.get(key);
  if (!sheet) {
    sheet = (async () => {
      const reply = await ask({ kind: "sheet", look });
      if (!reply.sheet) throw new Error("wardrobe: no sheet came back");
      const canvas = toCanvas(reply.sheet);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((made) => (made ? resolve(made) : reject(new Error("wardrobe: sheet did not encode"))), "image/png"),
      );
      const image = new Image();
      const url = URL.createObjectURL(blob);
      image.src = url;
      await image.decode();
      // Decoded, so the image no longer needs its URL.
      URL.revokeObjectURL(url);
      return image;
    })();
    sheet.catch(() => sheets.delete(key));
    sheets.set(key, sheet);
    while (sheets.size > MAX_SHEETS) sheets.delete(sheets.keys().next().value!);
  }
  return sheet;
}

/** The four standing frames of a look for the mirror, front/left/back/right. */
export async function lookPreviewFrames(look: FarmerLook): Promise<readonly HTMLCanvasElement[]> {
  const reply = await ask({ kind: "preview", look, frames: PREVIEW_FRAMES });
  const frames = new Map(reply.frames ?? []);
  return PREVIEW_FRAMES.map((frame) => {
    const image = frames.get(frame);
    if (!image) throw new Error("wardrobe: a preview frame is missing");
    return toCanvas(image);
  });
}
