import { clamp01, easeOutBack, easeOutCubic } from "@/lib/loading/orb-transition";

export const RING_ENTER_MS = 420;
export const RING_HOLD_MS = 380;
export const COIN_COUNT = 6;
export const COIN_STAGGER_MS = 130;
export const COIN_FLY_MS = 380;

const RING_ENTER_STAGGER = 0.45;
const HOLD_AT = RING_ENTER_MS + RING_HOLD_MS;
export const WIN_COINS_MS = HOLD_AT + (COIN_COUNT - 1) * COIN_STAGGER_MS + COIN_FLY_MS;

const ORBIT_SPEED = 1.1;
const SPIN_SPEED = 6.5;
const RING_TILT = 0.36;
const TAU = Math.PI * 2;

export interface CoinRing {
  readonly centre: { readonly x: number; readonly y: number };
  readonly radius: number;
  /** Each coin's place in the release order: 0 leaves first -- whichever
   * coin sits nearest the live target the moment the ring finishes forming. */
  readonly order: readonly number[];
  readonly launch: readonly { readonly x: number; readonly y: number }[];
}

export interface CoinFrame {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly alpha: number;
  readonly angle: number;
  readonly depth: number;
  readonly landed: boolean;
}

function ringPoint(centre: { x: number; y: number }, radius: number, index: number, ms: number) {
  const t = ms / 1000;
  const theta = t * ORBIT_SPEED + (index / COIN_COUNT) * TAU;
  const depth = Math.sin(theta);
  const bob = Math.sin(t * 3 + index * 0.9) * radius * 0.036;
  return { x: centre.x + Math.cos(theta) * radius, y: centre.y + depth * radius * RING_TILT + bob, depth };
}

export function makeCoinRing(centre: { x: number; y: number }, radius: number, toward: { x: number; y: number }): CoinRing {
  const launch = Array.from({ length: COIN_COUNT }, (_, i) => ringPoint(centre, radius, i, HOLD_AT));
  const byDistance = launch
    .map((point, i) => ({ i, d: Math.hypot(point.x - toward.x, point.y - toward.y) }))
    .sort((a, b) => a.d - b.d);
  const order: number[] = new Array(COIN_COUNT);
  byDistance.forEach(({ i }, rank) => (order[i] = rank));
  return { centre: { x: centre.x, y: centre.y }, radius, order, launch };
}

function staggeredEnter(ms: number, index: number): number {
  const start = (index / COIN_COUNT) * RING_ENTER_STAGGER * RING_ENTER_MS;
  return clamp01((ms - start) / (RING_ENTER_MS * (1 - RING_ENTER_STAGGER)));
}

/** Where coin `index` is at `ms`, its flight (once released) aimed at the live `target`. */
export function coinFrameAt(ring: CoinRing, index: number, ms: number, target: { x: number; y: number }): CoinFrame {
  const t = ms / 1000;
  const angle = t * SPIN_SPEED + (index / COIN_COUNT) * TAU;

  if (ms < RING_ENTER_MS) {
    const k = easeOutBack(staggeredEnter(ms, index));
    const spread = 0.3 + 0.7 * k;
    const theta = t * ORBIT_SPEED + (index / COIN_COUNT) * TAU;
    const depth = Math.sin(theta);
    const bob = Math.sin(t * 3 + index * 0.9) * ring.radius * 0.036;
    return {
      x: ring.centre.x + Math.cos(theta) * ring.radius * spread,
      y: ring.centre.y + depth * ring.radius * RING_TILT * spread + bob,
      scale: Math.max(0, k),
      alpha: Math.min(1, k * 1.6),
      angle,
      depth,
      landed: false,
    };
  }

  const leaveAt = HOLD_AT + ring.order[index] * COIN_STAGGER_MS;
  if (ms < leaveAt) {
    const point = ringPoint(ring.centre, ring.radius, index, ms);
    return { x: point.x, y: point.y, scale: 1, alpha: 1, angle, depth: point.depth, landed: false };
  }

  const u = clamp01((ms - leaveAt) / COIN_FLY_MS);
  const e = easeOutCubic(u);
  const launch = ring.launch[index];
  const x = launch.x + (target.x - launch.x) * e;
  const y = launch.y + (target.y - launch.y) * e - ring.radius * 0.55 * Math.sin(Math.PI * e);
  const scale = 1 - 0.85 * e;
  const flightAngle = t * SPIN_SPEED * (1 - 0.5 * e) + (index / COIN_COUNT) * TAU;
  return { x, y, scale, alpha: u >= 1 ? 0 : 1, angle: flightAngle, depth: 1, landed: u >= 1 };
}

/** How many coins have reached the target by `ms`. */
export function coinsLanded(ring: CoinRing, ms: number): number {
  let landed = 0;
  for (let i = 0; i < COIN_COUNT; i++) if (ms >= HOLD_AT + ring.order[i] * COIN_STAGGER_MS + COIN_FLY_MS) landed += 1;
  return landed;
}
