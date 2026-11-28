import { lineOfSight } from "./geometry";
import type { Vec, Wall } from "./types";

/**
 * Where a thumb on the right half of the screen points the gun. The thumb is a spot on the
 * glass, not a stick: the shot goes from the player toward that spot, so there is no centre to
 * wobble round and no lift-off to guess at. A thumb that lands on a zombie locks on to it
 * until it dies or the thumb moves away, and the shot leads it, because bullets take time to arrive.
 */

/** A zombie as aiming sees it. */
export interface Target {
  id: number;
  pos: Vec;
  radius: number;
  /** World units a second, worked out by the caller from where it was a moment ago. */
  vel: Vec;
}

/**
 * The way from the player's place on screen to the thumb. A thumb right on top of the player says
 * nothing about direction, so inside `minReach` the last aim stands.
 */
export function aimToward(from: Vec, thumb: Vec, minReach: number, last: number): number {
  const dx = thumb.x - from.x;
  const dy = thumb.y - from.y;
  if (Math.hypot(dx, dy) < minReach) return last;
  return Math.atan2(dy, dx);
}

/**
 * The zombie under a thumb (in world units): the one whose centre is nearest the touch among
 * those it lands on, counting `slack` of leeway round each, and that the player can see.
 */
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

/** A thumb locked on a zombie, and where on the glass it was when it locked. */
export interface Lock {
  id: number;
  at: Vec;
}

/**
 * Keeps the lock while its zombie is alive and in sight and the thumb has not slid more than
 * `breakAway` from where it locked. Otherwise the thumb takes whatever zombie it is over now, or none.
 * A zombie that walks out from under a held thumb stays locked: that is the point of it.
 */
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

/**
 * Where to aim at a moving target so a bullet of `speed` arrives as the target does,
 * assuming it keeps its heading.
 */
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
 * The trigger. A tap can start and end between two sim steps, and a pistol is still cooling down from
 * the last shot when the next tap lands, so a press is remembered for `TAP_BUFFER` seconds or until a shot goes out.
 */
export const TAP_BUFFER = 0.12;

export interface Trigger {
  down: boolean;
  buffer: number;
}

export function newTrigger(): Trigger {
  return { down: false, buffer: 0 };
}

/**
 * Whether the gun is asked to fire this step. `held` is true while a thumb is down, or for the one step
 * that a tap which already ended is read. An automatic gun fires while held; any other fires once per press.
 */
export function readTrigger(trigger: Trigger, held: boolean, automatic: boolean, dt: number): boolean {
  if (held && !trigger.down) trigger.buffer = TAP_BUFFER;
  else trigger.buffer = Math.max(0, trigger.buffer - dt);
  trigger.down = held;
  return automatic ? held || trigger.buffer > 0 : trigger.buffer > 0;
}

/** A shot went out: the press that asked for it is spent. */
export function shotFired(trigger: Trigger): void {
  trigger.buffer = 0;
}
