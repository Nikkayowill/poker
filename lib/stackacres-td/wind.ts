/** Wind over the top-down farm. */

const TAU = Math.PI * 2;

export function hashPoint(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const GUST_EVERY_MS = 9000;
const GUST_SPEED = 0.09;

export function gustAt(timeMs: number, x: number): number {
  const phase = ((timeMs * GUST_SPEED - x) / (GUST_EVERY_MS * GUST_SPEED)) % 1;
  const p = phase < 0 ? phase + 1 : phase;
  return Math.pow(Math.max(0, Math.sin(p * TAU)), 6);
}

export const BACKSWING = 0.25;

export function swayOffset(timeMs: number, x: number, y: number, amp = 1): number {
  const seed = hashPoint(x, y);
  const period = 3400 + seed * 2200;
  const own = Math.sin((timeMs / period) * TAU + seed * TAU);
  const lean = 0.35 + 0.4 * own + 0.6 * gustAt(timeMs, x);
  return Math.max(-BACKSWING, Math.min(1, lean)) * amp;
}

export const RUSTLE = [1, -1, 1, 0] as const;
export const RUSTLE_STEP_MS = 70;
export const RUSTLE_REACH = { x: 7, y: 5 };
export const RUSTLE_COOLDOWN_MS = 600;

export function rustleOffset(sinceMs: number): number | null {
  const step = Math.floor(sinceMs / RUSTLE_STEP_MS);
  return step < RUSTLE.length ? RUSTLE[step] : null;
}
