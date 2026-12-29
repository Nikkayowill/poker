/** Room for a whole cat or dog, not only for the point between its feet. */

import type { Point } from "./movement";

/** How far up the screen the rest of a pet lies when it is seen from behind. */
const BEHIND = 10;

type OpenAt = (x: number, y: number, water: boolean) => boolean;

/** How far a pet's side-on body reaches either side of its feet. `width` is its drawing's. */
export function petReach(width: number): number {
  return Math.round(width / 2) + 1;
}

export function petFits(p: Point, width: number, water: boolean, open: OpenAt): boolean {
  const reach = petReach(width);
  for (let x = -reach; x < reach; x += 8) if (!open(p.x + x, p.y, water)) return false;
  return open(p.x + reach, p.y, water) && open(p.x, p.y - BEHIND, water);
}

/** Whether it can walk straight from one place to another. One already up against something may still walk off it. */
export function petCanWalk(from: Point, to: Point, width: number, water: boolean, open: OpenAt): boolean {
  let clear = petFits(from, width, water, open);
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4);
  for (let i = 1; i <= steps; i++) {
    const p = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
    if (!open(p.x, p.y, water)) return false;
    const fits = petFits(p, width, water, open);
    if (clear && !fits) return false;
    clear ||= fits;
  }
  return clear;
}
