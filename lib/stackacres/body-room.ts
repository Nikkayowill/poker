/**
 * The room a body takes up on the ground, and moving without walking into the next one.
 *
 * Bodies are ovals in map px, resting on the feet, about as big as the animal is drawn: side on it is wide and shallow,
 * coming or going it is narrow and tall. A tall one in front of a small one hides it, so it keeps further off than one behind.
 *
 * Pure, and it allocates nothing in the common case: it runs for every animal on every frame of a phone.
 */

export interface BodyShape {
  /** Half its width and half its depth, side on. */
  readonly side: readonly [number, number];
  /** The same, head or tail on. */
  readonly end: readonly [number, number];
}

export interface Body {
  x: number;
  y: number;
  /** Which way it is looking, a unit vector. */
  readonly facing: { readonly x: number; readonly y: number };
  readonly shape: BodyShape;
}

function halfWidth({ shape, facing }: Body): number {
  return Math.hypot(shape.side[0] * facing.x, shape.end[0] * facing.y);
}

function halfDepth({ shape, facing }: Body): number {
  return Math.hypot(shape.side[1] * facing.x, shape.end[1] * facing.y);
}

/** How far `a`, stood at (x, y), is from `b`: 1 is just touching, 0 is on top of it. */
export function clearance(a: Body, b: Body, x = a.x, y = a.y): number {
  const da = halfDepth(a);
  const db = halfDepth(b);
  const across = Math.abs(x - b.x) / (halfWidth(a) + halfWidth(b));
  const down = Math.abs(y - da - b.y + db) / (da + db);
  // Square at the shoulders, as an animal is: two plain ovals would let the corners of one cover the other.
  return Math.cbrt(across ** 3 + down ** 3);
}

/** Whoever stands in the way of `a` stepping to (x, y). Already in each other's space, moving apart is no obstacle. */
export function inTheWay<T extends Body>(a: Body, others: readonly T[], x: number, y: number): T | null {
  for (const other of others) {
    if ((other as Body) === a || Math.abs(other.y - y) > 60 || Math.abs(other.x - x) > 80) continue;
    const next = clearance(a, other, x, y);
    if (next < 1 && next < clearance(a, other) - 1e-6) return other;
  }
  return null;
}

/** How far round an animal swings to pass another, a little and then a lot, in radians. */
const SWINGS: readonly number[] = [0, 0.6, 1.15];

/**
 * The step nearest to (dx, dy) that walks into nobody and stays on open ground, or null when it is hemmed in.
 * `side` is the way it goes round, 1 or -1: the same one each frame, or it would dither in front of what it is passing.
 */
export function stepRound(
  a: Body,
  others: readonly Body[],
  dx: number,
  dy: number,
  open: (x: number, y: number) => boolean,
  side: 1 | -1,
  swings = SWINGS.length,
): { x: number; y: number } | null {
  for (let i = 0; i < swings; i++) {
    for (const way of i === 0 ? [side] : [side, -side]) {
      const turn = SWINGS[i] * way;
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      // The wider the swing, the shorter the step: it is picking its way.
      const step = i === 0 ? 1 : i === 1 ? 0.85 : 0.6;
      const x = (dx * c - dy * s) * step;
      const y = (dx * s + dy * c) * step;
      if (open(a.x + x, a.y + y) && !inTheWay(a, others, a.x + x, a.y + y)) return { x, y };
    }
  }
  return null;
}

/** Turns the way it looks toward (dx, dy) over a few frames, so a wobble in its path is not a wobble in its head. */
export function lookToward(facing: { x: number; y: number }, dx: number, dy: number, dt: number, settles = 0.16): void {
  const d = Math.hypot(dx, dy);
  if (d < 0.01) return;
  const share = Math.min(1, dt / settles);
  let x = facing.x + (dx / d - facing.x) * share;
  let y = facing.y + (dy / d - facing.y) * share;
  const n = Math.hypot(x, y);
  if (n < 0.05) {
    x = dx / d;
    y = dy / d;
  } else {
    x /= n;
    y /= n;
  }
  facing.x = x;
  facing.y = y;
}

export type FourWay = "right" | "up" | "left" | "down";

/** Going at a slant, it turns only once it is this much more one way than the other. */
const STEEP = 1.35;

/** Which of the four drawings shows a body looking (x, y). Near a diagonal it keeps the one it has. */
export function fourWay(x: number, y: number, held: FourWay | null): FourWay {
  const across = Math.abs(x);
  const down = Math.abs(y);
  const sideOn = held === "left" || held === "right";
  const side = held === null ? across > down : sideOn ? down <= across * STEEP : across > down * STEEP;
  if (side) return x === 0 ? (sideOn ? held : "right") : x > 0 ? "right" : "left";
  return y > 0 ? "down" : "up";
}
