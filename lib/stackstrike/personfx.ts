import { STRIDE_PER_FRAME, WALK_FRAMES } from "./people";
import type { Vec } from "./types";

/**
 * How the people move beyond their walk frames. The sheets only have standing and walking frames, so all of
 * it is the body stretched, tilted and shifted. Pure so the numbers can be tested;
 * components/stackstrike/person-fx.ts draws what this says.
 */

/** How a body is drawn this frame: scaled, shifted off its place, tilted about its middle, and faded. */
export interface Look {
  x: number;
  y: number;
  dx: number;
  dy: number;
  tilt: number;
  alpha: number;
}

export const NEUTRAL: Look = { x: 1, y: 1, dx: 0, dy: 0, tilt: 0, alpha: 1 };

/** Several looks at once: their scales and fades multiply, their shifts and tilts add. */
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
/** Fast at first, then slowing. */
const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 2;
/** Which side of the screen a heading points to: the way a body leans over, or away. */
const side = (angle: number): 1 | -1 => (Math.cos(angle) >= 0 ? 1 : -1);

/** The share of a bite's wind-up spent rearing back; the rest is the snap forward. */
const REAR_SHARE = 0.7;

/**
 * A zombie rearing back to bite. `progress` runs from 0 as it plants its feet to 1 as the bite comes down,
 * `angle` is toward its target. It draws up taller, leans away and trembles, then snaps forward at the end.
 */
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

/** Seconds the body takes to settle after a bite comes down, for a hit and for a miss (which overshoots and stumbles). */
export const SNAP_SECONDS = { hit: 0.22, miss: 0.32 } as const;

/** After the bite comes down: still thrown forward and settling. A miss throws further and tips over its own feet. */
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

/** Seconds a blow keeps a zombie wobbling, which is what the knife's stagger lasts. */
export const REEL_SECONDS = 0.4;

/** Reeling from a heavy hit: swaying and shaking on the spot, settling as it recovers. `seed` keeps a crowd out of step. */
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

/** How far each kind rocks from side to side as it walks, in radians, and how high it bobs, in pixels. */
const SHAMBLE: Record<string, { sway: number; bob: number }> = {
  walker: { sway: 0.05, bob: 0.8 },
  runner: { sway: 0.03, bob: 1.2 },
  bloater: { sway: 0.07, bob: 0.6 },
  armored: { sway: 0.025, bob: 0.5 },
  spitter: { sway: 0.04, bob: 0.9 },
};
const NO_SHAMBLE = { sway: 0, bob: 0 };

/** The walk: a shamble from side to side and a small bob on each step, from how far it has walked. */
export function shambleLook(kind: string, walked: number, moving: boolean): Look {
  if (!moving) return NEUTRAL;
  const { sway, bob } = SHAMBLE[kind] ?? NO_SHAMBLE;
  const cycle = (walked / (STRIDE_PER_FRAME * WALK_FRAMES)) * Math.PI * 2;
  return { x: 1, y: 1, dx: 0, dy: -Math.abs(Math.sin(cycle * 2)) * bob || 0, tilt: Math.sin(cycle) * sway, alpha: 1 };
}

/** Seconds a zombie takes to rise into view when it first appears. */
export const RISE_SECONDS = 0.4;

/** A zombie just come into the world: fading in as it pulls itself up out of the ground. */
export function riseLook(age: number): Look {
  if (age >= RISE_SECONDS) return NEUTRAL;
  const t = clamp01(age / RISE_SECONDS);
  return { x: 0.92 + 0.08 * t, y: 0.92 + 0.08 * t, dx: 0, dy: 10 * (1 - t), tilt: 0, alpha: t };
}

/** A bloater swells and settles, faster and fuller the nearer the player is to its burst. `near` runs from 0 (far) to 1 (right at it). */
export function swellLook(clock: number, seed: number, near: number): Look {
  const n = clamp01(near);
  const size = 1 + (0.03 + 0.05 * n) * Math.sin(clock * (5 + 6 * n) + seed);
  return { x: size, y: size, dx: 0, dy: 0, tilt: 0, alpha: 1 };
}

/** Seconds the player takes to settle after a hit. */
export const RECOIL_SECONDS = 0.2;

/** The player taking a blow: thrown back along its heading, rocking and squashed, settling. `angle` is the way the blow was going. */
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

/** The knife: the body lunges along the aim through the middle of the swing and comes back. `progress` runs from 0 to 1 over the swing. */
export function knifeLook(progress: number, aim: number): Look {
  if (progress <= 0 || progress >= 1) return NEUTRAL;
  const reach = Math.sin(progress * Math.PI);
  return { x: 1 + 0.04 * reach, y: 1 - 0.05 * reach, dx: Math.cos(aim) * 6 * reach, dy: Math.sin(aim) * 6 * reach, tilt: side(aim) * 0.08 * reach, alpha: 1 };
}

/** The player's walk: a bob on each step. Standing, a slow breath. */
export function stepLook(walked: number, moving: boolean, clock: number): Look {
  if (!moving) {
    const breath = 1 + 0.008 * Math.sin(clock * 2.2);
    return { x: 1, y: breath, dx: 0, dy: 0, tilt: 0, alpha: 1 };
  }
  const cycle = (walked / (STRIDE_PER_FRAME * WALK_FRAMES)) * Math.PI * 2;
  return { x: 1, y: 1, dx: 0, dy: -Math.abs(Math.sin(cycle * 2)) * 1.4, tilt: 0, alpha: 1 };
}

/** How many whole strides were completed between two distances walked, so a puff of dust can be kicked up for each. */
export function stridesCrossed(before: number, after: number, stride: number): number {
  if (stride <= 0 || after <= before) return 0;
  return Math.floor(after / stride) - Math.floor(before / stride);
}

/** Where a knife swing has got to. */
export interface Slash {
  /** Where the blade points now, and where the swing began. */
  now: number;
  from: number;
  /** How visible the trail is: full at the start, gone at the end. */
  alpha: number;
}

/**
 * The knife swinging across the front of the player. It sweeps the whole cone, starting on one side (`dir`
 * is 1 or -1, and alternates from swing to swing) and ending on the other. `progress` runs from 0 to 1.
 */
export function slash(aim: number, cone: number, dir: 1 | -1, progress: number): Slash {
  const p = clamp01(progress);
  const from = aim - dir * cone;
  return { from, now: from + dir * cone * 2 * easeOut(p), alpha: 1 - p * p };
}

/** Points along an arc of a circle, from angle `a0` to `a1`, for drawing a curve with straight lines. */
export function arcPoints(centre: Vec, radius: number, a0: number, a1: number, steps: number): Vec[] {
  const out: Vec[] = [];
  const count = Math.max(1, Math.round(steps));
  for (let n = 0; n <= count; n += 1) {
    const angle = a0 + ((a1 - a0) * n) / count;
    out.push({ x: centre.x + Math.cos(angle) * radius, y: centre.y + Math.sin(angle) * radius });
  }
  return out;
}

/** A slice of a circle pointing along `angle`, `half` radians to each side: the danger a bite is rearing to put on the ground. */
export function wedgePoints(centre: Vec, angle: number, radius: number, half: number, steps: number): Vec[] {
  return [{ x: centre.x, y: centre.y }, ...arcPoints(centre, radius, angle - half, angle + half, steps)];
}
