import { BOSS } from "../content";
import { distance, lineOfSight, resolveCircleAgainstWalls } from "../geometry";
import type { EnemyState, SimState, Vec } from "../types";
import { crowdLimit, paceJitter, roundHealth, roundPace } from "../waves";
import { enemyDef, livePlayers, nearestPlayer, random, activeBarricades, crowdSize } from "./core";

/** Where and how zombies appear. */

export function pickSpawn(state: SimState): Vec {
  const windows = activeBarricades(state);
  if (windows.length > 0) return windows[Math.floor(random(state) * windows.length)].spawn;
  const { spawns } = state.arena;
  const walls = state.walls;
  const watchers = livePlayers(state).map((player) => player.pos);
  const nearest = (spawn: Vec): number => Math.min(...watchers.map((watcher) => distance(spawn, watcher)));
  const far = spawns.filter((spawn) => nearest(spawn) >= 360);
  const hidden = far.filter((spawn) => !watchers.some((watcher) => lineOfSight(spawn, watcher, walls)));
  const pool = hidden.length > 0 ? hidden : far;
  if (pool.length > 0) return pool[Math.floor(random(state) * pool.length)];
  return spawns.reduce((best, spawn) => (nearest(spawn) > nearest(best) ? spawn : best), spawns[0]);
}

export function spawnZombie(state: SimState, defId: string | undefined): void {
  if (!defId) return;
  spawnEnemy(state, defId, pickSpawn(state), 34);
}

export function spawnEnemy(state: SimState, defId: string, at: Vec, spread: number): void {
  const def = enemyDef(defId);
  const angle = random(state) * Math.PI * 2;
  const away = random(state) * spread;
  const pos = { x: at.x + Math.cos(angle) * away, y: at.y + Math.sin(angle) * away };
  resolveCircleAgainstWalls(pos, def.radius, state.walls);
  const health = def.boss ? def.health * state.players.length : Math.round(def.health * roundHealth(state.wave.number));
  const boss = def.boss;
  const id = state.nextId++;
  const target = nearestPlayer(state, pos);
  state.enemies.push({
    id,
    defId,
    pace: boss ? 1 : roundPace(state.wave.number) * paceJitter(id),
    pos,
    facing: target ? Math.atan2(target.pos.y - pos.y, target.pos.x - pos.x) : 0,
    health,
    maxHealth: health,
    cooldown: 0.5,
    hurt: 0,
    stagger: 0,
    strike: 0,
    act: boss ? { mode: "dormant", left: 0, nextRoar: boss.roarEvery * 0.6, nextCharge: boss.chargeEvery * 0.7, heading: 0, struck: false, phase: 0 } : undefined,
  });
}

/** Up to `wanted` zombies rise in a ring round it, as many as the crowd limit has room for. */
export function summon(state: SimState, enemy: EnemyState, wanted: number, kindOf: (n: number) => string): void {
  const count = Math.min(wanted, crowdLimit(state.players.length) - crowdSize(state));
  for (let n = 0; n < count; n += 1) {
    const angle = (n / wanted) * Math.PI * 2 + enemy.facing;
    spawnEnemy(state, kindOf(n), { x: enemy.pos.x + Math.cos(angle) * BOSS.addsRing, y: enemy.pos.y + Math.sin(angle) * BOSS.addsRing }, 0);
  }
}
