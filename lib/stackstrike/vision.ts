import { PLAYER_GLOW, SENSE } from "./content";
import { distance, segmentWallHit } from "./geometry";
import type { Arena, EnemyState, Room, Vec, Wall } from "./types";

/**
 * Light and sight shapes. The scene draws the pool of light round the player
 * from these polygons, cut short by walls the same way the sim's line of sight
 * is, so what is drawn and what counts as lit agree.
 */

/** Shortest signed angle from `from` to `to`, in -PI..PI. */
export function angleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function castRay(origin: Vec, angle: number, range: number, walls: readonly Wall[]): Vec {
  const end = { x: origin.x + Math.cos(angle) * range, y: origin.y + Math.sin(angle) * range };
  let nearest = 1;
  for (const wall of walls) {
    const t = segmentWallHit(origin, end, wall);
    if (t !== null && t < nearest) nearest = t;
  }
  return { x: origin.x + (end.x - origin.x) * nearest, y: origin.y + (end.y - origin.y) * nearest };
}

/** A full circle of sight around the origin, cut short by walls. */
export function glowPolygon(origin: Vec, walls: readonly Wall[], radius: number = PLAYER_GLOW.radius, rays = 32): Vec[] {
  const points: Vec[] = [];
  for (let n = 0; n < rays; n += 1) {
    points.push(castRay(origin, (n / rays) * Math.PI * 2, radius, walls));
  }
  return points;
}

/** The room a point is in, or the nearest one when it stands in a doorway. */
export function roomAt(arena: Arena, point: Vec): Room | null {
  let best: Room | null = null;
  let bestDistance = Infinity;
  for (const room of arena.rooms) {
    const { x, y, w, h } = room.rect;
    const dx = Math.max(x - point.x, 0, point.x - (x + w));
    const dy = Math.max(y - point.y, 0, point.y - (y + h));
    const dist = Math.hypot(dx, dy);
    if (dist < bestDistance) {
      best = room;
      bestDistance = dist;
    }
  }
  return best;
}

/**
 * The zombies the player can make out: everyone within `SENSE.range`, walls or
 * no walls. They are fully clear when close and fade toward the edge of the
 * range, and anyone farther off is not shown at all until the player gets closer.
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
