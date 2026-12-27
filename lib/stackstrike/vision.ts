import { SENSE } from "./content";
import { distance } from "./geometry";
import type { EnemyState, Vec } from "./types";

export function angleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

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
