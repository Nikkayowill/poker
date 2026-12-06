import { WEAPONS } from "./content";
import type { Vec } from "./types";

/**
 * What a gun throws off: spent cases and dropped magazines that arc, bounce and lie where they land,
 * puffs of smoke at the muzzle, the nudge the camera takes from a shot, and the streak a bullet leaves.
 * Pure, so the physics can be tested; the scene only draws what this says and plays the sound of a landing.
 */

export const GRAVITY = 950;

export type DebrisKind = "brass" | "shell" | "mag";

/** How far behind its head a beam reaches. */
export const BEAM_TRAIL = 220;

/** How long a beam shot is drawn, `travelled` units from the muzzle. Never longer than the way it has come, so it starts at the muzzle and not behind the gun. */
export function beamReach(travelled: number): number {
  return Math.min(BEAM_TRAIL, Math.max(0, travelled));
}

/** The stream guns. They leave no case or magazine and show no muzzle flash. */
export const NO_BRASS_GUNS: ReadonlySet<string> = new Set(Object.values(WEAPONS).filter((weapon) => weapon.trait?.stream).map((weapon) => weapon.id));

/** A thing falling to the ground. `x`,`y` are where it is on the ground and `z` how high above it, so it is drawn at y - z. */
export interface Debris {
  kind: DebrisKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  spin: number;
  bounces: number;
  rest: boolean;
  /** Seconds since it came out. */
  age: number;
}

/** How bouncy each kind is, how long it lies there, and how many times it may bounce. */
const DEBRIS = {
  brass: { restitution: 0.42, bounces: 2, lies: 5 },
  shell: { restitution: 0.3, bounces: 1, lies: 6 },
  mag: { restitution: 0.18, bounces: 1, lies: 8 },
} as const;

/** How high above the ground the gun is held, in world units. */
export const HELD_HEIGHT = 26;

/** Fastest a landing is counted as (world units per second), so the sound can be scaled from 0 to 1. */
const HARD_LANDING = 320;
/** A landing slower than this makes no sound. */
const SOFT_LANDING = 40;

/**
 * A case thrown out of the gun's port, up and to the shooter's right with a little kick back, spinning.
 * `port` is where it comes out in the world, as drawn.
 */
export function ejectCasing(port: Vec, aim: number, kind: "brass" | "shell", roll: () => number): Debris {
  const side = 55 + roll() * 45;
  const back = 10 + roll() * 22;
  const right = { x: -Math.sin(aim), y: Math.cos(aim) };
  return {
    kind,
    x: port.x,
    y: port.y + HELD_HEIGHT,
    z: HELD_HEIGHT,
    vx: right.x * side - Math.cos(aim) * back,
    vy: right.y * side - Math.sin(aim) * back,
    vz: 150 + roll() * 90,
    angle: roll() * Math.PI * 2,
    spin: (roll() < 0.5 ? -1 : 1) * (14 + roll() * 16),
    bounces: 0,
    rest: false,
    age: 0,
  };
}

/** A magazine dropped from the grip: it just falls, with a small push away from the body. */
export function dropMagazine(grip: Vec, aim: number, roll: () => number): Debris {
  const right = { x: -Math.sin(aim), y: Math.cos(aim) };
  const push = 8 + roll() * 12;
  return {
    kind: "mag",
    x: grip.x,
    y: grip.y + HELD_HEIGHT - 6,
    z: HELD_HEIGHT - 6,
    vx: right.x * push,
    vy: right.y * push,
    vz: 25,
    angle: aim,
    spin: (roll() < 0.5 ? -1 : 1) * (3 + roll() * 3),
    bounces: 0,
    rest: false,
    age: 0,
  };
}

/**
 * Moves one piece forward. Returns how hard it hit the ground (0 to 1) on the step it lands or bounces, so the
 * scene can play the sound then, and null on every other step.
 */
export function stepDebris(piece: Debris, dt: number): number | null {
  piece.age += dt;
  if (piece.rest) return null;
  piece.vz -= GRAVITY * dt;
  piece.x += piece.vx * dt;
  piece.y += piece.vy * dt;
  piece.z += piece.vz * dt;
  piece.angle += piece.spin * dt;
  if (piece.z > 0) return null;

  piece.z = 0;
  const impact = -piece.vz;
  const kind = DEBRIS[piece.kind];
  if (impact > SOFT_LANDING && piece.bounces < kind.bounces) {
    piece.vz = impact * kind.restitution;
    piece.vx *= 0.55;
    piece.vy *= 0.55;
    piece.spin *= 0.5;
    piece.bounces += 1;
  } else {
    piece.vz = 0;
    piece.vx = 0;
    piece.vy = 0;
    piece.spin = 0;
    piece.rest = true;
  }
  return impact > SOFT_LANDING ? Math.min(1, impact / HARD_LANDING) : null;
}

/** How visible a piece is: fully for most of the time it lies there, then fading out. 0 means it can be removed. */
export function debrisAlpha(piece: Debris): number {
  const lies = DEBRIS[piece.kind].lies;
  if (!piece.rest) return 1;
  const left = lies - (piece.age - 0.4);
  return Math.max(0, Math.min(1, left / 1.2));
}

/* -------------------------------------------------------------------- smoke */

export interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Side of the square, in world units, growing as it drifts. */
  size: number;
  grow: number;
  life: number;
  max: number;
  alpha: number;
}

/** How much smoke a shot from each gun leaves: puffs, their size, and how long they hang about. `every` thins out a fast gun. */
export const SMOKE: Record<string, { puffs: number; size: number; life: number; alpha: number; every: number }> = {
  pistol: { puffs: 2, size: 3, life: 0.7, alpha: 0.32, every: 1 },
  smg: { puffs: 1, size: 2.5, life: 0.55, alpha: 0.26, every: 3 },
  shotgun: { puffs: 4, size: 5, life: 1.1, alpha: 0.38, every: 1 },
};

/** Puffs for one shot, born at the muzzle, drifting on along the aim and up. */
export function smokePuffs(tip: Vec, aim: number, weaponId: string, roll: () => number): Puff[] {
  const spec = SMOKE[weaponId] ?? SMOKE.pistol;
  const out: Puff[] = [];
  for (let n = 0; n < spec.puffs; n += 1) {
    const speed = 14 + roll() * 26;
    const life = spec.life * (0.75 + roll() * 0.5);
    out.push({
      x: tip.x + (roll() - 0.5) * 3,
      y: tip.y + (roll() - 0.5) * 3,
      vx: Math.cos(aim) * speed + (roll() - 0.5) * 10,
      vy: Math.sin(aim) * speed - 10 - roll() * 14,
      size: spec.size * (0.8 + roll() * 0.4),
      grow: 7 + roll() * 6,
      life,
      max: life,
      alpha: spec.alpha,
    });
  }
  return out;
}

export function stepPuff(puff: Puff, dt: number): void {
  puff.x += puff.vx * dt;
  puff.y += puff.vy * dt;
  // The drift slows as it spreads into the air.
  puff.vx *= Math.max(0, 1 - 2.2 * dt);
  puff.vy *= Math.max(0, 1 - 1.6 * dt);
  puff.size += puff.grow * dt;
  puff.life -= dt;
}

/* ------------------------------------------------------------ camera and tracer */

/** How far the camera is nudged back by a shot from each gun, in world units. */
export const KICK: Record<string, number> = { pistol: 2.2, smg: 1.1, shotgun: 5.5 };
/** The camera never wanders further than this from where it belongs. */
export const KICK_LIMIT = 7;
/** How fast the nudge settles, per second. */
const KICK_SETTLE = 16;

export function addKick(kick: Vec, aim: number, weaponId: string): void {
  const push = KICK[weaponId] ?? KICK.pistol;
  kick.x -= Math.cos(aim) * push;
  kick.y -= Math.sin(aim) * push;
  const length = Math.hypot(kick.x, kick.y);
  if (length > KICK_LIMIT) {
    kick.x *= KICK_LIMIT / length;
    kick.y *= KICK_LIMIT / length;
  }
}

export function settleKick(kick: Vec, dt: number): void {
  const keep = Math.exp(-KICK_SETTLE * dt);
  kick.x *= keep;
  kick.y *= keep;
  if (Math.abs(kick.x) < 0.01) kick.x = 0;
  if (Math.abs(kick.y) < 0.01) kick.y = 0;
}

/** A piece of a bullet's streak: from, to, how see-through it is, how thick, and whether it is the white-hot core. */
export interface TracerSegment {
  from: Vec;
  to: Vec;
  alpha: number;
  width: number;
  hot: boolean;
}

/** Seconds of flight the streak stretches back over. A pellet's is shorter: eight of them are a spray, not eight lasers. */
const TRACER_SECONDS = 0.05;
const PELLET_TRACER_SECONDS = 0.03;

/** A streak that is bright at the bullet and fades away behind it, in four pieces. */
export function tracer(pos: Vec, vel: Vec, pellet: boolean): TracerSegment[] {
  const seconds = pellet ? PELLET_TRACER_SECONDS : TRACER_SECONDS;
  const at = (back: number): Vec => ({ x: pos.x - vel.x * seconds * back, y: pos.y - vel.y * seconds * back });
  const steps = [
    { a: 1, b: 0.7, alpha: 0.12, width: 1.5 },
    { a: 0.7, b: 0.42, alpha: 0.35, width: 2 },
    { a: 0.42, b: 0.18, alpha: 0.7, width: 2.5 },
    { a: 0.18, b: 0, alpha: 1, width: 2.5 },
  ];
  const out: TracerSegment[] = steps.map((step) => ({ from: at(step.a), to: at(step.b), alpha: step.alpha, width: step.width, hot: false }));
  out.push({ from: at(0.3), to: at(0), alpha: 1, width: 1, hot: true });
  return out;
}
