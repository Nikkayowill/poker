import { AIM_ASSIST, SENSE } from "./content";
import { distance, lineOfSight } from "./geometry";
import type { EnemyState, Vec, Wall } from "./types";

/** Aiming and awareness helpers: aim assist, and which zombies are near enough to point an arrow at. */

/** Shortest signed angle from `from` to `to`, in -PI..PI. */
export function angleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Nudges an aim angle toward a visible enemy that is almost in the sights, so a
 * thumb on a small screen does not have to be perfect. The pull is strongest
 * dead on and fades to nothing at the edge of the cone.
 */
export function assistAim(
  aim: number,
  from: Vec,
  targets: readonly { pos: Vec; radius: number }[],
  walls: readonly Wall[],
  range: number,
): number {
  let best = aim;
  let bestOff = Infinity;
  for (const target of targets) {
    const dist = distance(from, target.pos);
    if (dist > range || dist < 1) continue;
    // A farther enemy covers fewer degrees, so the cone shrinks with distance.
    const cone = Math.min(AIM_ASSIST.maxCone, Math.atan2(target.radius + AIM_ASSIST.slack, dist));
    const angle = Math.atan2(target.pos.y - from.y, target.pos.x - from.x);
    const off = Math.abs(angleDiff(aim, angle));
    if (off > cone || off >= bestOff) continue;
    if (!lineOfSight(from, target.pos, walls)) continue;
    bestOff = off;
    best = aim + angleDiff(aim, angle) * AIM_ASSIST.pull * (1 - off / cone);
  }
  return best;
}

/**
 * The zombies near enough to matter: everyone within `SENSE.range`. The scene points an arrow at the ones just
 * off screen, stronger the closer they are.
 */
export function sensedEnemies(player: Vec, enemies: readonly EnemyState[]): { enemy: EnemyState; strength: number }[] {
  const out: { enemy: EnemyState; strength: number }[] = [];
  for (const enemy of enemies) {
    const dist = distance(player, enemy.pos);
    if (dist > SENSE.range) continue;
    const fade = dist <= SENSE.clearRange ? 1 : 1 - (dist - SENSE.clearRange) / (SENSE.range - SENSE.clearRange);
    out.push({ enemy, strength: SENSE.farStrength + (1 - SENSE.farStrength) * fade });
  }
  return out;
}
