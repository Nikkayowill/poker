/** The room a person takes up on the ground, and how anyone on foot gets round someone standing there. */

import type { Point } from "./movement";

/** How far apart, in map px, two people's feet are when they stand side by side (rx) or one behind the other (ry). */
export const PERSON = { rx: 14, ry: 12 } as const;

export interface Body extends Point {
  rx: number;
  ry: number;
}

/** How far apart two people's feet are, where 1 is just touching and 0 is one inside the other. */
export function gapBetween(a: Point, b: Point, room: { rx: number; ry: number } = PERSON): number {
  return Math.hypot((a.x - b.x) / room.rx, (a.y - b.y) / room.ry);
}

export function bodyInTheWay(from: Point, to: Point, bodies: readonly Body[]): Body | null {
  let nearest: Body | null = null;
  let least = 1;
  for (const body of bodies) {
    const after = gapBetween(to, body, body);
    // Walking off someone he is already on is always allowed, or he could never get clear.
    if (after >= least || after >= gapBetween(from, body, body)) continue;
    nearest = body;
    least = after;
  }
  return nearest;
}

/**
 * One step from `from` towards `to` that doesn't walk into anybody: straight on when it's clear, otherwise round the
 * side he is already nearer. `side` is the way round he took last time, so he doesn't dither. Null when there is no way.
 */
export function stepRound(
  from: Point,
  to: Point,
  bodies: readonly Body[],
  fits: (p: Point) => boolean,
  side = 0,
): { at: Point; side: number } | null {
  const body = bodyInTheWay(from, to, bodies);
  if (!body) return { at: to, side: 0 };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return null;
  // The slope of the body's edge beside him, worked out as if it were a circle.
  const nx = (from.x - body.x) / (body.rx * body.rx);
  const ny = (from.y - body.y) / (body.ry * body.ry);
  const n = Math.hypot(nx, ny);
  const edge = n > 1e-6 ? { x: -ny / n, y: nx / n } : { x: -dy / length, y: dx / length };
  const along = edge.x * dx + edge.y * dy;
  const first = side || (Math.abs(along) > length * 0.12 ? Math.sign(along) : 1);
  for (const way of [first, -first]) {
    const at = { x: from.x + edge.x * way * length, y: from.y + edge.y * way * length };
    if (fits(at) && !bodyInTheWay(from, at, bodies.filter((other) => other !== body))) return { at, side: way };
  }
  return null;
}
