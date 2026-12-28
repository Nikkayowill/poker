import { mulberry32 } from "../seeded-random";
import { clamp01 } from "./geometry";
import type { BossAct, BossTraits, Vec } from "./types";

/** How far the charge or pounce being wound up will carry, for drawing its lane. */
export function chargeLength(traits: BossTraits, act: BossAct): number {
  return traits.chargeSpeed * ((act.pounce ? act.landIn : undefined) ?? traits.chargeSeconds);
}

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

interface RingLook {
  radius: number;
  alpha: number;
  width: number;
}

export function ringLook(ring: Ring): RingLook | null {
  const t = (ring.age - ring.delay) / ring.life;
  if (t < 0 || t >= 1) return null;
  const eased = 1 - (1 - t) ** 3;
  return { radius: ring.from + (ring.to - ring.from) * eased, alpha: 1 - t, width: Math.max(1, ring.width * (1 - t * 0.7)) };
}

export function ringDone(ring: Ring): boolean {
  return ring.age - ring.delay >= ring.life;
}

export interface Pose {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export const PLAIN_POSE: Pose = { x: 1, y: 1, dx: 0, dy: 0 };

export function crouchPose(ready: number, clock: number, still: boolean): Pose {
  const r = clamp01(ready);
  const shake = still ? 0 : 1.8 * r;
  return { x: 1 + 0.1 * r, y: 1 - 0.14 * r, dx: Math.sin(clock * 83) * shake, dy: Math.cos(clock * 67) * shake * 0.5 };
}

export function risePose(ready: number, still: boolean): Pose {
  const r = clamp01(ready);
  const eased = 1 - (1 - r) ** 2;
  return { x: 1 + 0.06 * r, y: 1 + 0.04 * r, dx: 0, dy: still ? 0 : -16 * eased };
}

export function roarPose(clock: number, still: boolean): Pose {
  return { x: 0.97, y: 1.06, dx: still ? 0 : Math.sin(clock * 71) * 1.4, dy: 0 };
}

export const CHARGE_POSE: Pose = { x: 1.08, y: 0.94, dx: 0, dy: 0 };

export const WINDED_POSE: Pose = { x: 1.04, y: 0.94, dx: 0, dy: 0 };

export function sleepPose(clock: number, seed: number): Pose {
  return { x: 1, y: 1 + 0.025 * Math.sin(clock * 1.9 + seed), dx: 0, dy: 0 };
}

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The same cracks every time for the same place, so the ones that grow during a wind-up are the ones left behind. */
export function seedAt(pos: Vec): number {
  return (Math.round(pos.x) * 73856093) ^ (Math.round(pos.y) * 19349663);
}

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

export function chevrons(length: number, clock: number, spacing: number, speed: number): number[] {
  const out: number[] = [];
  if (length <= 0 || spacing <= 0) return out;
  const shift = (clock * speed) % spacing;
  for (let at = shift; at < length; at += spacing) out.push(at);
  return out;
}

interface Dot {
  x: number;
  y: number;
  front: boolean;
}

export function dizzyDots(clock: number, count: number, width: number): Dot[] {
  const out: Dot[] = [];
  for (let n = 0; n < count; n += 1) {
    const turn = clock * 3 + (n / count) * Math.PI * 2;
    out.push({ x: Math.cos(turn) * width, y: Math.sin(turn) * width * 0.35, front: Math.sin(turn) > 0 });
  }
  return out;
}

export function emberRate(phase: number): number {
  if (phase <= 0) return 0;
  return phase === 1 ? 7 : 18;
}

export interface Speck {
  vx: number;
  vy: number;
  size: number;
}

export function dustBehind(heading: number, count: number, speed: number, roll: () => number): Speck[] {
  const out: Speck[] = [];
  for (let n = 0; n < count; n += 1) {
    const angle = heading + Math.PI + (roll() - 0.5) * 1.8;
    const pace = speed * (0.3 + roll() * 0.7);
    out.push({ vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, size: 4 + roll() * 6 });
  }
  return out;
}

export function dustRing(count: number, radius: number, roll: () => number): Speck[] {
  const out: Speck[] = [];
  for (let n = 0; n < count; n += 1) {
    const angle = (n / count) * Math.PI * 2 + (roll() - 0.5) * 0.4;
    const pace = radius * 1.9 * (0.55 + roll() * 0.45);
    out.push({ vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, size: 6 + roll() * 7 });
  }
  return out;
}
