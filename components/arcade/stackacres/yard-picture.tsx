"use client";

import { loadAtlas, useCanvas } from "./grocery-art";
import type { YardDecorKind } from "@/lib/stackacres/yard-decor";

const COMMON = "/stackacres-td/common/yard-decor";
const WIDTH = 72;
const HEIGHT = 60;

/** A yard piece in the tray, as big as fits. */
export function YardPicture({ kind }: { kind: YardDecorKind }) {
  const ref = useCanvas(
    async (canvas) => {
      const { image, frames } = await loadAtlas(`${COMMON}.png`, `${COMMON}.json`);
      const frame = frames[kind]?.frame;
      const ctx = canvas.getContext("2d");
      if (!frame || !ctx) return;
      const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
      canvas.width = WIDTH * dpr;
      canvas.height = HEIGHT * dpr;
      const room = Math.min(canvas.width / frame.w, canvas.height / frame.h, 3 * dpr);
      const scale = room >= 1 ? Math.floor(room) : room;
      const w = Math.round(frame.w * scale);
      const h = Math.round(frame.h * scale);
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h, Math.round((canvas.width - w) / 2), Math.round((canvas.height - h) / 2), w, h);
    },
    [kind],
  );
  return <canvas ref={ref} className="sa-grocery-pic" style={{ width: WIDTH, height: HEIGHT }} aria-hidden="true" />;
}
