import { mulberry32Step } from "@/lib/seeded-random";
import { ENEMIES, FINALE } from "../content";
import { distance, segmentWallHit } from "../geometry";
import type { Arena, Barricade, EnemyDefinition, EnemyState, HeldWeapon, PlayerState, Rect, SimState, Vec, Wall } from "../types";
import { weaponAt } from "../weapons";

/** The small questions every other rules file asks: who is standing, what a player holds, which rooms are open. */

export const STEP_SECONDS = 1 / 60;
export const WEAPON_SWAP_DELAY = 0.15;
export const MAX_PLAYERS = 4;
export const SPAWN_OFFSETS: readonly Vec[] = [
  { x: 0, y: 0 },
  { x: 40, y: 0 },
  { x: -40, y: 0 },
  { x: 0, y: 40 },
];

/** A new list each time: the path map is cached by its identity. */
export function wallsWithDoors(arena: Arena, open: readonly string[]): Wall[] {
  const shut = (arena.doors ?? []).filter((door) => !open.includes(door.id)).map((door) => door.rect);
  return [...arena.walls, ...shut];
}

export function enemyDef(id: string): EnemyDefinition {
  const enemy = ENEMIES[id];
  if (!enemy) throw new Error(`Unknown enemy ${id}`);
  return enemy;
}

export function heldWeapon(player: PlayerState, index: number): HeldWeapon {
  return weaponAt(player.weaponIds[index], player.tiers[index] ?? 0, player.perks);
}

export function currentWeapon(player: PlayerState): HeldWeapon {
  return heldWeapon(player, player.weaponIndex);
}

export function isDown(player: PlayerState): boolean {
  return player.health <= 0;
}

export function livePlayers(state: SimState): PlayerState[] {
  return state.players.filter((player) => !isDown(player));
}

export function nearestPlayer(state: SimState, from: Vec): PlayerState | null {
  let best: PlayerState | null = null;
  let bestAway = Infinity;
  for (const player of state.players) {
    if (isDown(player)) continue;
    const away = distance(player.pos, from);
    if (away < bestAway) {
      best = player;
      bestAway = away;
    }
  }
  return best;
}

export function random(state: SimState): number {
  const [next, value] = mulberry32Step(state.rng);
  state.rng = next;
  return value;
}

export function awardPoints(state: SimState, player: PlayerState, amount: number): number {
  const earned = amount * (state.doubleLeft > 0 ? 2 : 1);
  player.points += earned;
  player.score += earned;
  state.score += earned;
  return earned;
}

/** Every player is paid the full amount, down or not. */
export function awardTeam(state: SimState, amount: number): number {
  let earned = 0;
  for (const player of state.players) earned = awardPoints(state, player, amount);
  return earned;
}

/** How far along a→b (0 to 1) the first wall is, or Infinity. */
export function wallAlong(state: SimState, a: Vec, b: Vec): number {
  let nearest = Infinity;
  for (const wall of state.walls) {
    const t = segmentWallHit(a, b, wall);
    if (t !== null && t < nearest) nearest = t;
  }
  return nearest;
}

export function rectCentre(rect: Rect): Vec {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

export function rectDistance(point: Vec, rect: Rect): number {
  const dx = Math.max(rect.x - point.x, 0, point.x - (rect.x + rect.w));
  const dy = Math.max(rect.y - point.y, 0, point.y - (rect.y + rect.h));
  return Math.hypot(dx, dy);
}

export function roomOpen(state: SimState, roomId: string): boolean {
  const { arena } = state;
  if (arena.startRoom === undefined || arena.startRoom === roomId) return true;
  return (arena.doors ?? []).some((door) => door.opens === roomId && state.doorsOpen.includes(door.id));
}

export function activeBarricades(state: SimState): Barricade[] {
  return (state.arena.barricades ?? []).filter((barricade) => roomOpen(state, barricade.room));
}

export function boardsAt(state: SimState, id: string): number {
  return state.barricades.find((barricade) => barricade.id === id)?.boards ?? 0;
}

export function fuseGuarded(state: SimState, fuseId: string): boolean {
  const place = state.arena.egg?.guardians?.find((guardian) => guardian.fuse === fuseId);
  return place !== undefined && state.enemies.some((enemy) => enemy.guard === place.id && enemy.health > 0);
}

export function isSleepingGuardian(enemy: EnemyState): boolean {
  return enemy.guard !== undefined && isDormant(enemy);
}

export function crowdSize(state: SimState): number {
  return state.enemies.reduce((count, enemy) => (isSleepingGuardian(enemy) ? count : count + 1), 0);
}

export function isDormant(enemy: EnemyState): boolean {
  return enemy.act?.mode === "dormant";
}

export function isFinale(state: SimState): boolean {
  return state.wave.number === FINALE.round && (state.arena.chapter ?? 1) > 1;
}
