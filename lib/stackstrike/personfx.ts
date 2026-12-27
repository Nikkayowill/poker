import { STRIDE_PER_FRAME, WALK_FRAMES } from "./people";
import type { Vec } from "./types";

export interface Look {
  x: number;
  y: number;
  dx: number;
  dy: number;
  tilt: number;
  alpha: number;
}

export const NEUTRAL: Look = { x: 1, y: 1, dx: 0, dy: 0, tilt: 0, alpha: 1 };

export function blend(...looks: Look[]): Look {
  const out = { ...NEUTRAL };
  for (const look of looks) {
    out.x *= look.x;
    out.y *= look.y;
    out.dx += look.dx;
    out.dy += look.dy;
    out.tilt += look.tilt;
    out.alpha *= look.alpha;
  }
  return out;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 2;
const side = (angle: number): 1 | -1 => (Math.cos(angle) >= 0 ? 1 : -1);

const REAR_SHARE = 0.7;

export function rearLook(progress: number, angle: number, clock: number): Look {
  const p = clamp01(progress);
  const rear = easeOut(Math.min(1, p / REAR_SHARE));
  const snap = p > REAR_SHARE ? ((p - REAR_SHARE) / (1 - REAR_SHARE)) ** 2 : 0;
  const along = -9 * rear + 13 * snap;
  const tremble = Math.sin(clock * 85) * 1.2 * rear * (1 - snap);
  return {
    x: 1 - 0.05 * rear + 0.1 * snap,
    y: 1 + 0.1 * rear - 0.14 * snap,
    dx: Math.cos(angle) * along + tremble,
    dy: Math.sin(angle) * along,
    tilt: side(angle) * (-0.22 * rear + 0.3 * snap),
    alpha: 1,
  };
}

export const SNAP_SECONDS = { hit: 0.22, miss: 0.32 } as const;

export function snapLook(age: number, angle: number, hit: boolean): Look {
  const length = hit ? SNAP_SECONDS.hit : SNAP_SECONDS.miss;
  if (age < 0 || age >= length) return NEUTRAL;
  const left = (1 - age / length) ** 2;
  const along = (hit ? 9 : 14) * left;
  return {
    x: 1 + 0.1 * left,
    y: 1 - 0.08 * left,
    dx: Math.cos(angle) * along,
    dy: Math.sin(angle) * along,
    tilt: side(angle) * (hit ? 0.07 : 0.17) * left,
    alpha: 1,
  };
}

export const REEL_SECONDS = 0.4;

export function reelLook(stagger: number, clock: number, seed: number): Look {
  if (stagger <= 0) return NEUTRAL;
  const strength = clamp01(stagger / (REEL_SECONDS / 2));
  return {
    x: 1,
    y: 1 - 0.05 * strength,
    dx: Math.sin(clock * 50 + seed) * 1.2 * strength,
    dy: 0,
    tilt: Math.sin(clock * 34 + seed) * 0.12 * strength,
    alpha: 1,
  };
}

const SHAMBLE: Record<string, { sway: number; bob: number }> = {
  walker: { sway: 0.05, bob: 0.8 },
  runner: { sway: 0.03, bob: 1.2 },
  bloater: { sway: 0.07, bob: 0.6 },
  armored: { sway: 0.025, bob: 0.5 },
  spitter: { sway: 0.04, bob: 0.9 },
};
const NO_SHAMBLE = { sway: 0, bob: 0 };

export function shambleLook(kind: string, walked: number, moving: boolean): Look {
  if (!moving) return NEUTRAL;
  const { sway, bob } = SHAMBLE[kind] ?? NO_SHAMBLE;
  const cycle = (walked / (STRIDE_PER_FRAME * WALK_FRAMES)) * Math.PI * 2;
  return { x: 1, y: 1, dx: 0, dy: -Math.abs(Math.sin(cycle * 2)) * bob || 0, tilt: Math.sin(cycle) * sway, alpha: 1 };
}

export const RISE_SECONDS = 0.4;

export function riseLook(age: number): Look {
  if (age >= RISE_SECONDS) return NEUTRAL;
  const t = clamp01(age / RISE_SECONDS);
  return { x: 0.92 + 0.08 * t, y: 0.92 + 0.08 * t, dx: 0, dy: 10 * (1 - t), tilt: 0, alpha: t };
}

export function swellLook(clock: number, seed: number, near: number): Look {
  const n = clamp01(near);
  const size = 1 + (0.03 + 0.05 * n) * Math.sin(clock * (5 + 6 * n) + seed);
  return { x: size, y: size, dx: 0, dy: 0, tilt: 0, alpha: 1 };
}

export const RECOIL_SECONDS = 0.2;

export function recoilLook(age: number, angle: number): Look {
  if (age < 0 || age >= RECOIL_SECONDS) return NEUTRAL;
  const left = (1 - age / RECOIL_SECONDS) ** 2;
  return {
    x: 1 + 0.08 * left,
    y: 1 - 0.08 * left,
    dx: Math.cos(angle) * 7 * left,
    dy: Math.sin(angle) * 7 * left,
    tilt: side(angle) * 0.1 * left,
    alpha: 1,
  };
}

export function knifeLook(progress: number, aim: number): Look {
  if (progress <= 0 || progress >= 1) return NEUTRAL;
  const reach = Math.sin(progress * Math.PI);
  return { x: 1 + 0.04 * reach, y: 1 - 0.05 * reach, dx: Math.cos(aim) * 6 * reach, dy: Math.sin(aim) * 6 * reach, tilt: side(aim) * 0.08 * reach, alpha: 1 };
}

export function stepLook(walked: number, moving: boolean, clock: number): Look {
  if (!moving) {
    const breath = 1 + 0.008 * Math.sin(clock * 2.2);
    return { x: 1, y: breath, dx: 0, dy: 0, tilt: 0, alpha: 1 };
  }
  const cycle = (walked / (STRIDE_PER_FRAME * WALK_FRAMES)) * Math.PI * 2;
  return { x: 1, y: 1, dx: 0, dy: -Math.abs(Math.sin(cycle * 2)) * 1.4, tilt: 0, alpha: 1 };
}

export function stridesCrossed(before: number, after: number, stride: number): number {
  if (stride <= 0 || after <= before) return 0;
  return Math.floor(after / stride) - Math.floor(before / stride);
}

export interface Slash {
  now: number;
  from: number;
  alpha: number;
}

export function slash(aim: number, cone: number, dir: 1 | -1, progress: number): Slash {
  const p = clamp01(progress);
  const from = aim - dir * cone;
  return { from, now: from + dir * cone * 2 * easeOut(p), alpha: 1 - p * p };
}

export function arcPoints(centre: Vec, radius: number, a0: number, a1: number, steps: number): Vec[] {
  const out: Vec[] = [];
  const count = Math.max(1, Math.round(steps));
  for (let n = 0; n <= count; n += 1) {
    const angle = a0 + ((a1 - a0) * n) / count;
    out.push({ x: centre.x + Math.cos(angle) * radius, y: centre.y + Math.sin(angle) * radius });
  }
  return out;
}

export function wedgePoints(centre: Vec, angle: number, radius: number, half: number, steps: number): Vec[] {
  return [{ x: centre.x, y: centre.y }, ...arcPoints(centre, radius, angle - half, angle + half, steps)];
}
