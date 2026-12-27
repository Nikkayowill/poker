import type { Vec } from "./types";

/** A thumb rarely pushes the full width of the pad, so full speed comes at `FULL` of its radius. */
export const STICK = { dead: 0.1, full: 0.55 };

export function stickMove(offset: Vec): Vec {
  const length = Math.hypot(offset.x, offset.y);
  if (length <= STICK.dead) return { x: 0, y: 0 };
  const strength = Math.min(1, (length - STICK.dead) / (STICK.full - STICK.dead));
  return { x: (offset.x / length) * strength, y: (offset.y / length) * strength };
}
