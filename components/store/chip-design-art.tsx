"use client";

import { useEffect, useRef } from "react";
import { paintFace, paintWall } from "@/components/table/scene/chip-painter";
import type { ChipMaterial } from "@/lib/scene/chips/chip-spec";

// sin(28deg), the racetrack camera's CAMERA_ELEVATION_DEG in lib/scene/table-anchors.ts.
const FACE_SQUASH = 0.47;

const WALL_TO_RADIUS = 0.24;

function draw(ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number, material: ChipMaterial): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const rx = Math.min(width, height) * 0.42;
  const ry = rx * FACE_SQUASH;
  const wall = rx * WALL_TO_RADIUS;

  ctx.save();
  ctx.translate(width / 2, (height - (ry * 2 + wall)) / 2 + ry);
  paintWall(ctx, rx, ry, wall, material.body, material.spot, 0);
  paintFace(ctx, rx, ry, material, 0, null, FACE_SQUASH);
  ctx.restore();
}

export function ChipDesignArt({ material, className }: { material: ChipMaterial; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const redraw = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      draw(ctx, rect.width, rect.height, dpr, material);
    };

    redraw();
    const observer = new ResizeObserver(redraw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [material]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
