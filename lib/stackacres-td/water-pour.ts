/** Water leaving the can. */

import type { Facing } from "./work-square";

export interface Point {
  x: number;
  y: number;
}

export const POUR_FRAMES_BEFORE = 3;

export const POUR_FRAME_INDEX = POUR_FRAMES_BEFORE + 1;

export const POUR_MS = 360;

export const POUR_HOLD_MS = 160;

export const SPOUT: Readonly<Record<Facing, { at: Point; lift: number }>> = {
  down: { at: { x: -1, y: -1 }, lift: 4 },
  up: { at: { x: 0, y: -22 }, lift: 10 },
  left: { at: { x: -16, y: -13 }, lift: 6 },
  right: { at: { x: 15, y: -13 }, lift: 6 },
};

export const POUR_DROPS = 10;

export const DROP_FALL_MS = 150;

export const DROP_COLOURS = [0x00bfff, 0xadd8e6] as const;

export const SPLASH_SPREAD = { x: 4, y: 2 } as const;

export interface Drop {
  delay: number;
  land: Point;
}

export function pourDrops(count = POUR_DROPS): Drop[] {
  const drops: Drop[] = [];
  const release = POUR_HOLD_MS - DROP_FALL_MS / 3;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996;
    const reach = Math.sqrt((i + 0.5) / count);
    drops.push({
      delay: count > 1 ? Math.round((release * i) / (count - 1)) : 0,
      land: {
        x: Math.round(Math.cos(angle) * reach * SPLASH_SPREAD.x),
        y: Math.round(Math.sin(angle) * reach * SPLASH_SPREAD.y),
      },
    });
  }
  return drops;
}

export function dropPoint(spout: Point, lift: number, land: Point, t: number): Point {
  const k = Math.max(0, Math.min(1, t));
  const groundX = spout.x + (land.x - spout.x) * k;
  const groundY = spout.y + lift + (land.y - spout.y - lift) * k;
  return { x: groundX, y: groundY - lift * (1 - k * k) };
}
