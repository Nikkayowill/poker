import { lineOfSight } from "./geometry";
import type { Vec, Wall } from "./types";

export interface Target {
  id: number;
  pos: Vec;
  radius: number;
  vel: Vec;
}

/** A thumb right on top of the player gives no direction, so inside `minReach` the last aim stands. */
export function aimToward(from: Vec, thumb: Vec, minReach: number, last: number): number {
  const dx = thumb.x - from.x;
  const dy = thumb.y - from.y;
  if (Math.hypot(dx, dy) < minReach) return last;
  return Math.atan2(dy, dx);
}

export function targetUnder(touch: Vec, targets: readonly Target[], slack: number, from: Vec, walls: readonly Wall[]): Target | null {
  let best: Target | null = null;
  let bestDistance = Infinity;
  for (const target of targets) {
    const dist = Math.hypot(touch.x - target.pos.x, touch.y - target.pos.y);
    if (dist > target.radius + slack || dist >= bestDistance) continue;
    if (!lineOfSight(from, target.pos, walls)) continue;
    best = target;
    bestDistance = dist;
  }
  return best;
}

export interface Lock {
  id: number;
  at: Vec;
}

/** A zombie that walks out from under a held thumb stays locked: that is the point of it. */
export function updateLock(
  lock: Lock | null,
  thumb: Vec,
  over: Target | null,
  targets: readonly Target[],
  visible: (target: Target) => boolean,
  breakAway: number,
): Lock | null {
  if (lock) {
    const target = targets.find((candidate) => candidate.id === lock.id);
    if (target && visible(target) && Math.hypot(thumb.x - lock.at.x, thumb.y - lock.at.y) <= breakAway) return lock;
  }
  return over ? { id: over.id, at: { x: thumb.x, y: thumb.y } } : null;
}

/** Never lead a target by more than this long, so a bad guess at its speed cannot throw a shot far off. */
export const MAX_LEAD_SECONDS = 0.45;

export function leadPoint(from: Vec, target: { pos: Vec; vel: Vec }, speed: number): Vec {
  const dx = target.pos.x - from.x;
  const dy = target.pos.y - from.y;
  const { x: vx, y: vy } = target.vel;
  const a = vx * vx + vy * vy - speed * speed;
  const b = 2 * (dx * vx + dy * vy);
  const c = dx * dx + dy * dy;
  let time: number;
  if (vx === 0 && vy === 0) {
    time = 0;
  } else if (a >= -1e-9) {
    // It outruns the bullet: no meeting point exists, so aim where it will be after a straight flight.
    time = Math.sqrt(c) / speed;
  } else {
    time = (-b - Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
  }
  time = Math.max(0, Math.min(MAX_LEAD_SECONDS, time));
  return { x: target.pos.x + vx * time, y: target.pos.y + vy * time };
}

/**
 * A tap can start and end between two sim steps, or land during the last shot's cooldown, so a press is
 * remembered for this many seconds or until a shot goes out.
 */
export const TAP_BUFFER = 0.12;

export interface Trigger {
  down: boolean;
  buffer: number;
}

export function newTrigger(): Trigger {
  return { down: false, buffer: 0 };
}

export function readTrigger(trigger: Trigger, held: boolean, automatic: boolean, dt: number): boolean {
  if (held && !trigger.down) trigger.buffer = TAP_BUFFER;
  else trigger.buffer = Math.max(0, trigger.buffer - dt);
  trigger.down = held;
  return automatic ? held || trigger.buffer > 0 : trigger.buffer > 0;
}

export function shotFired(trigger: Trigger): void {
  trigger.buffer = 0;
}
