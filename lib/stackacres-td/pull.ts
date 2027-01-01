/** How a ripe crop comes out of the ground and into the farmer's hands. */

interface Point {
  x: number;
  y: number;
}

export const PULL_GRIP_MS = 160;

export const PULL_POP_MS = 340;

export const PULL_CATCH_MS = 510;

export const PULL_RISE_MS = 60;

export const PULL_RISE_PX = 5;

const PULL_HOP_PX = 9;

/** The cupped pose shared by harvest and the start of sowing. */
export function pullHands(feet: Point, side: "up" | "down" | "left" | "right"): Point {
  const reach = side === "left" ? -4 : side === "right" ? 4 : 0;
  return { x: feet.x + reach, y: feet.y - 11 };
}

export const PULL_HELD_SCALE = 0.7;

export const PULL_SETTLE_MS = 200;

export function pullHopPoint(t: number, from: Point, to: Point, hop = PULL_HOP_PX): Point {
  const k = Math.min(1, Math.max(0, t));
  return {
    x: from.x + (to.x - from.x) * k,
    y: from.y + (to.y - from.y) * k - hop * 4 * k * (1 - k),
  };
}
