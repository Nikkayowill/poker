import { WEAPONS } from "./content";
import type { Vec } from "./types";

export const GRAVITY = 950;

export type DebrisKind = "brass" | "shell" | "mag";

export const BEAM_TRAIL = 220;

export function beamReach(travelled: number): number {
  return Math.min(BEAM_TRAIL, Math.max(0, travelled));
}

export const NO_BRASS_GUNS: ReadonlySet<string> = new Set(Object.values(WEAPONS).filter((weapon) => weapon.trait?.stream).map((weapon) => weapon.id));

/** `x`,`y` are on the ground and `z` is the height, so it is drawn at y - z. */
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
  age: number;
}

const DEBRIS = {
  brass: { restitution: 0.42, bounces: 2, lies: 5 },
  shell: { restitution: 0.3, bounces: 1, lies: 6 },
  mag: { restitution: 0.18, bounces: 1, lies: 8 },
} as const;

export const HELD_HEIGHT = 26;

const HARD_LANDING = 320;
const SOFT_LANDING = 40;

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

export function debrisAlpha(piece: Debris): number {
  const lies = DEBRIS[piece.kind].lies;
  if (!piece.rest) return 1;
  const left = lies - (piece.age - 0.4);
  return Math.max(0, Math.min(1, left / 1.2));
}

export interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  life: number;
  max: number;
  alpha: number;
}

export const SMOKE: Record<string, { puffs: number; size: number; life: number; alpha: number; every: number }> = {
  pistol: { puffs: 2, size: 3, life: 0.7, alpha: 0.32, every: 1 },
  smg: { puffs: 1, size: 2.5, life: 0.55, alpha: 0.26, every: 3 },
  shotgun: { puffs: 4, size: 5, life: 1.1, alpha: 0.38, every: 1 },
};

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
  puff.vx *= Math.max(0, 1 - 2.2 * dt);
  puff.vy *= Math.max(0, 1 - 1.6 * dt);
  puff.size += puff.grow * dt;
  puff.life -= dt;
}

export const KICK: Record<string, number> = { pistol: 2.2, smg: 1.1, shotgun: 5.5 };
export const KICK_LIMIT = 7;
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

export interface TracerSegment {
  from: Vec;
  to: Vec;
  alpha: number;
  width: number;
  hot: boolean;
}

const TRACER_SECONDS = 0.05;
const PELLET_TRACER_SECONDS = 0.03;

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
