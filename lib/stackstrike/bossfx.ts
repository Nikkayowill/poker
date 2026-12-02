import { mulberry32 } from "../seeded-random";
import type { Vec } from "./types";

/**
 * How the guardians and the Foreman move their bodies and mark the ground around them. Pure so the numbers
 * can be tested; components/stackstrike/boss-fx.ts only draws what this says.
 */

/** An expanding ring on the ground. `delay` holds it back so several can follow one another. */
export interface Ring {
  x: number;
  y: number;
  from: number;
  to: number;
  age: number;
  life: number;
  delay: number;
  color: number;
  width: number;
}

export interface RingLook {
  radius: number;
  alpha: number;
  width: number;
}

/** Where a ring is now, or null while it is still waiting or once it has faded. It spreads fast and slows, thinning as it goes. */
export function ringLook(ring: Ring): RingLook | null {
  const t = (ring.age - ring.delay) / ring.life;
  if (t < 0 || t >= 1) return null;
  const eased = 1 - (1 - t) ** 3;
  return { radius: ring.from + (ring.to - ring.from) * eased, alpha: 1 - t, width: Math.max(1, ring.width * (1 - t * 0.7)) };
}

/** True once a ring has nothing left to show. */
export function ringDone(ring: Ring): boolean {
  return ring.age - ring.delay >= ring.life;
}

/** How a body is stretched, and how far it is moved off its place (up is negative), for the boss's pose. */
export interface Pose {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export const PLAIN_POSE: Pose = { x: 1, y: 1, dx: 0, dy: 0 };

/** Before a lunge it drops low and widens, shaking harder the closer the lunge is. `ready` runs from 0 to 1 over the wind-up. */
export function crouchPose(ready: number, clock: number, still: boolean): Pose {
  const r = clamp01(ready);
  const shake = still ? 0 : 1.8 * r;
  return { x: 1 + 0.1 * r, y: 1 - 0.14 * r, dx: Math.sin(clock * 83) * shake, dy: Math.cos(clock * 67) * shake * 0.5 };
}

/** Before a slam it rises off the ground and swells, and stays up until the slam lands. */
export function risePose(ready: number, still: boolean): Pose {
  const r = clamp01(ready);
  const eased = 1 - (1 - r) ** 2;
  return { x: 1 + 0.06 * r, y: 1 + 0.04 * r, dx: 0, dy: still ? 0 : -16 * eased };
}

/** Roaring: the body swells and trembles. */
export function roarPose(clock: number, still: boolean): Pose {
  return { x: 0.97, y: 1.06, dx: still ? 0 : Math.sin(clock * 71) * 1.4, dy: 0 };
}

/** Running a lunge: leaning into it. */
export const CHARGE_POSE: Pose = { x: 1.08, y: 0.94, dx: 0, dy: 0 };

/** Winded after a lunge or a slam: slumped. */
export const WINDED_POSE: Pose = { x: 1.04, y: 0.94, dx: 0, dy: 0 };

/** A sleeping guardian breathes: a slow swell, a few percent tall. `seed` keeps two of them out of step. */
export function sleepPose(clock: number, seed: number): Pose {
  return { x: 1, y: 1 + 0.025 * Math.sin(clock * 1.9 + seed), dx: 0, dy: 0 };
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The same cracks every time for the same place, so the ones that grow during a wind-up are the ones left behind. */
export function seedAt(pos: Vec): number {
  return (Math.round(pos.x) * 73856093) ^ (Math.round(pos.y) * 19349663);
}

/**
 * Cracks running out of the middle of a slam, as a few jagged lines of four segments each. `grow` runs from 0
 * to 1 and says how far along its length each one has got; none reaches past `radius`.
 */
export function cracks(seed: number, rays: number, radius: number, grow: number): Segment[] {
  const roll = mulberry32(seed);
  const out: Segment[] = [];
  const reach = clamp01(grow);
  for (let ray = 0; ray < rays; ray += 1) {
    const heading = (ray / rays) * Math.PI * 2 + (roll() - 0.5) * 0.5;
    const length = radius * (0.55 + roll() * 0.4);
    // The jitter is rolled for all four pieces whether or not they are drawn yet, so growth never changes the shape.
    const wobble = [0, 1, 2, 3, 4].map(() => (roll() - 0.5) * 0.35);
    let from = { x: 0, y: 0 };
    for (let piece = 0; piece < 4; piece += 1) {
      const start = piece / 4;
      const end = (piece + 1) / 4;
      if (reach <= start) break;
      const stop = Math.min(end, reach);
      const aim = heading + wobble[piece + 1];
      const to = { x: Math.cos(aim) * length * stop, y: Math.sin(aim) * length * stop };
      out.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y });
      from = to;
    }
  }
  return out;
}

/** Where the arrows inside a charge lane are, as distances from the boss along it. They march toward the far end. */
export function chevrons(length: number, clock: number, spacing: number, speed: number): number[] {
  const out: number[] = [];
  if (length <= 0 || spacing <= 0) return out;
  const shift = (clock * speed) % spacing;
  for (let at = shift; at < length; at += spacing) out.push(at);
  return out;
}

export interface Dot {
  x: number;
  y: number;
  /** True while it is on the near side, so it is drawn bigger and in front. */
  front: boolean;
}

/** A winded boss has dots circling over its head, on a flat ellipse so it reads as a ring seen from above and to one side. */
export function dizzyDots(clock: number, count: number, width: number): Dot[] {
  const out: Dot[] = [];
  for (let n = 0; n < count; n += 1) {
    const turn = clock * 3 + (n / count) * Math.PI * 2;
    out.push({ x: Math.cos(turn) * width, y: Math.sin(turn) * width * 0.35, front: Math.sin(turn) > 0 });
  }
  return out;
}

/** How many embers a boss throws up each second: none until it is angry, then more at each stage. */
export function emberRate(phase: number): number {
  if (phase <= 0) return 0;
  return phase === 1 ? 7 : 18;
}

export interface Speck {
  vx: number;
  vy: number;
  size: number;
}

/** Dust kicked up behind a body running along `heading`: a fan behind it, never ahead. */
export function dustBehind(heading: number, count: number, speed: number, roll: () => number): Speck[] {
  const out: Speck[] = [];
  for (let n = 0; n < count; n += 1) {
    const angle = heading + Math.PI + (roll() - 0.5) * 1.8;
    const pace = speed * (0.3 + roll() * 0.7);
    out.push({ vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, size: 4 + roll() * 6 });
  }
  return out;
}

/** Dust thrown out from the middle of a slam, all the way round, fast enough to cover most of `radius` in about half a second. */
export function dustRing(count: number, radius: number, roll: () => number): Speck[] {
  const out: Speck[] = [];
  for (let n = 0; n < count; n += 1) {
    const angle = (n / count) * Math.PI * 2 + (roll() - 0.5) * 0.4;
    const pace = radius * 1.9 * (0.55 + roll() * 0.45);
    out.push({ vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, size: 6 + roll() * 7 });
  }
  return out;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
