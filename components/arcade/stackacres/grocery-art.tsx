"use client";

import { useEffect, useRef } from "react";
import { itemVariants, type GroceryItemKind } from "@/lib/stackacres/grocery-layout";
import { isSpeaker, speakerSheet } from "@/lib/stackacres/speech";
import { housePieces } from "@/lib/stackacres/house-layout";
import { piecesNamed } from "@/lib/stackacres/restaurant-layout";

interface AtlasFrame {
  frame: { x: number; y: number; w: number; h: number };
}
interface Atlas {
  image: HTMLImageElement;
  frames: Record<string, AtlasFrame>;
}

const atlases = new Map<string, Promise<Atlas>>();

export function loadAtlas(png: string, json: string): Promise<Atlas> {
  const key = `${png}|${json}`;
  let pending = atlases.get(key);
  if (!pending) {
    pending = Promise.all([
      fetch(json).then((res) => res.json() as Promise<{ frames: Record<string, AtlasFrame> }>),
      new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = png;
      }),
    ]).then(([data, image]) => ({ image, frames: data.frames }));
    pending.catch(() => atlases.delete(key));
    atlases.set(key, pending);
  }
  return pending;
}

const ROOM = "/stackacres-td/areas/grocery";
const roomAtlas = () => loadAtlas(`${ROOM}/props.png`, `${ROOM}/props.json`);
const decorAtlas = () => loadAtlas(`${ROOM}/decor.png`, `${ROOM}/decor.json`);

export function useCanvas(draw: (canvas: HTMLCanvasElement) => Promise<void>, deps: readonly unknown[]) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let live = true;
    void draw(canvas).catch(() => {
      if (live) canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller names what the picture depends on
  }, deps);
  return ref;
}

interface PicturePiece {
  frame: string;
  x: number;
  y: number;
  ax: number;
  ay: number;
  w: number;
  h: number;
  scale: number;
  flat?: boolean;
}

function paintPieces<P extends PicturePiece>(canvas: HTMLCanvasElement, pieces: readonly P[], atlasOf: (piece: P) => Atlas, width: number, height: number): void {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const piece of pieces) {
    x0 = Math.min(x0, piece.x - piece.ax);
    y0 = Math.min(y0, piece.y - piece.ay);
    x1 = Math.max(x1, piece.x - piece.ax + piece.w);
    y1 = Math.max(y1, piece.y - piece.ay + piece.h);
  }
  if (!Number.isFinite(x0)) return;
  const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
  const fit = Math.max(1, Math.floor(Math.min((width * dpr) / ((x1 - x0) * 2), (height * dpr) / ((y1 - y0) * 2))));
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const drawnW = (x1 - x0) * 2 * fit;
  const drawnH = (y1 - y0) * 2 * fit;
  const left = Math.round((canvas.width - drawnW) / 2);
  const top = Math.round(canvas.height - drawnH);
  for (const piece of [...pieces].sort((a, b) => (a.flat === b.flat ? a.y - b.y : a.flat ? -1 : 1))) {
    const atlas = atlasOf(piece);
    const frame = atlas.frames[piece.frame]?.frame;
    if (!frame) continue;
    const scale = piece.scale * 2 * fit;
    ctx.drawImage(
      atlas.image,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      left + (piece.x - piece.ax - x0) * 2 * fit,
      top + (piece.y - piece.ay - y0) * 2 * fit,
      frame.w * scale,
      frame.h * scale,
    );
  }
}

export function GroceryItemPicture({ kind, width = 72, height = 48 }: { kind: GroceryItemKind; width?: number; height?: number }) {
  const ref = useCanvas(
    async (canvas) => {
      const [room, decor] = await Promise.all([roomAtlas(), decorAtlas()]);
      paintPieces(canvas, itemVariants(kind)[0], (piece) => (piece.atlas === "decor" ? decor : room), width, height);
    },
    [kind, width, height],
  );
  return <canvas ref={ref} className="sa-grocery-pic" style={{ width, height }} aria-hidden="true" />;
}

const RESTAURANT = "/stackacres-td/areas/restaurant/pieces";

export function RestaurantPicture({ name, width = 72, height = 48 }: { name: string; width?: number; height?: number }) {
  const ref = useCanvas(
    async (canvas) => {
      const atlas = await loadAtlas(`${RESTAURANT}.png`, `${RESTAURANT}.json`);
      paintPieces(canvas, piecesNamed(name), () => atlas, width, height);
    },
    [name, width, height],
  );
  return <canvas ref={ref} className="sa-grocery-pic" style={{ width, height }} aria-hidden="true" />;
}

const HOUSE = "/stackacres-td/areas/farmhouse/pieces";

export function HousePicture({ name, width = 72, height = 48 }: { name: string; width?: number; height?: number }) {
  const ref = useCanvas(
    async (canvas) => {
      const atlas = await loadAtlas(`${HOUSE}.png`, `${HOUSE}.json`);
      paintPieces(canvas, housePieces(name), () => atlas, width, height);
    },
    [name, width, height],
  );
  return <canvas ref={ref} className="sa-grocery-pic" style={{ width, height }} aria-hidden="true" />;
}

export function StaffPortrait({ name, scale = 3 }: { name: string; scale?: number }) {
  if (!isSpeaker(name)) return null;
  const size = 22 * scale;
  return (
    <span
      className="sa-grocery-face"
      style={{ width: size, height: size, backgroundImage: `url(${speakerSheet(name)})` }}
      aria-hidden="true"
    />
  );
}
