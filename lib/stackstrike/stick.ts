import type { Vec } from "./types";

/**
 * The move stick is a thumb on glass, and a thumb rarely pushes the full width of the pad. If top speed needed
 * the full width, a normal push would be half speed, and a runner would catch up. Past `DEAD` the stick ramps up
 * to full speed by `FULL` of the pad's radius, and everything beyond is full speed.
 */
export const STICK = { dead: 0.1, full: 0.55 };

/** The stick's offset (each axis -1..1, length up to 1) turned into the move the sim reads. */
export function stickMove(offset: Vec): Vec {
  const length = Math.hypot(offset.x, offset.y);
  if (length <= STICK.dead) return { x: 0, y: 0 };
  const strength = Math.min(1, (length - STICK.dead) / (STICK.full - STICK.dead));
  return { x: (offset.x / length) * strength, y: (offset.y / length) * strength };
}
