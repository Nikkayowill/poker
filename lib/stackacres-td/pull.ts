/** How a ripe crop comes out of the ground and into the farmer's hands. */

export interface Point {
  x: number;
  y: number;
}

export const PULL_FRAMES_BEFORE_GRIP = 3;

export const PULL_FRAMES_BEFORE_POP = 5;

export const PULL_FRAMES_BEFORE_CATCH = 7;

export const PULL_GRIP_MS = 160;

export const PULL_POP_MS = 340;

export const PULL_CATCH_MS = 510;

export const PULL_RISE_MS = 60;

export const PULL_RISE_PX = 5;

export const PULL_HOP_PX = 9;

export const PULL_HANDS_ABOVE_FEET = 12;

export const PULL_HELD_SCALE = 0.7;

export const PULL_SETTLE_MS = 200;

export function pullHopPoint(t: number, from: Point, to: Point, hop = PULL_HOP_PX): Point {
  const k = Math.min(1, Math.max(0, t));
  return {
    x: from.x + (to.x - from.x) * k,
    y: from.y + (to.y - from.y) * k - hop * 4 * k * (1 - k),
  };
}
