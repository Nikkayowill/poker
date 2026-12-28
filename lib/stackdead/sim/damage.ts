import { BARRELS, BARRICADE, GRENADES, PICKUPS, POINTS, PUDDLES, REVIVE } from "../content";
import { angleDiff, distance } from "../geometry";
import type { BarrelState, BossTraits, EnemyDefinition, EnemyState, OozeTraits, KillHow, PickupKind, PlayerState, SimState, Vec } from "../types";
import { isHoundRound } from "../waves";
import { enemyDef, isDown, livePlayers, random, awardPoints, awardTeam, isDormant, isFinale } from "./core";

/**
 * Everything that hurts a player or a zombie, and what a death leaves behind. These call each other in chains
 * (a blast pops a barrel, which blasts), so they live together.
 */

const PLAYER_HURT_FLASH = 0.15;
export const ENEMY_HURT_FLASH = 0.1;
const KNOCKBACK_RADIUS = 13;
const PLAIN_HIT: HitKind = { how: "body", knockback: 0, stagger: 0 };

export function shatter(state: SimState, enemy: EnemyState, push: Vec | null, by: PlayerState, how: KillHow): void {
  enemy.frozen = 0;
  state.events.push({ type: "shatter", pos: { ...enemy.pos } });
  damageEnemy(state, enemy, enemy.health, enemy.pos, push, by, { how, knockback: 0, stagger: 0 });
}

export function breaksFrozen(enemy: EnemyState, byFreeze: boolean): boolean {
  return !!enemy.frozen && !byFreeze && !enemyDef(enemy.defId).boss;
}

export function damagePlayer(state: SimState, player: PlayerState, amount: number, at: Vec): void {
  if (isDown(player)) return;
  player.health -= amount;
  player.hurt = PLAYER_HURT_FLASH;
  player.sinceHurt = 0;
  state.damageTaken += amount;
  state.events.push({ type: "hit", pos: { ...at }, target: "player", player: player.id });
  if (player.health <= 0) {
    player.health = 0;
    player.bleedLeft = REVIVE.bleedSeconds;
    player.revive = 0;
    state.events.push({ type: "down", player: player.id });
    if (state.players.every(isDown)) {
      state.status = "dead";
      state.events.push({ type: "dead" });
    }
  }
}

function leavePuddle(state: SimState, at: Vec, ooze: OozeTraits): void {
  state.puddles.push({ id: state.nextId++, pos: { ...at }, radius: ooze.radius, left: ooze.seconds, damage: ooze.damage, tick: PUDDLES.tick });
  if (state.puddles.length > PUDDLES.max) state.puddles.shift();
  state.events.push({ type: "puddle", pos: { ...at }, radius: ooze.radius });
}

interface HitKind {
  how: KillHow;
  knockback: number;
  stagger: number;
}

export function armorAgainst(def: EnemyDefinition, enemy: EnemyState, dir: Vec): number {
  if (!def.shield) return def.armor;
  const fromShooter = Math.atan2(-dir.y, -dir.x);
  const off = Math.abs(angleDiff(enemy.facing, fromShooter));
  return off <= def.shield.arc ? def.armor : 1;
}

export function damageEnemy(state: SimState, enemy: EnemyState, amount: number, at: Vec, push: Vec | null, by: PlayerState | null, kind: HitKind = PLAIN_HIT): void {
  if (isDormant(enemy)) return;
  const def = enemyDef(enemy.defId);
  enemy.health -= state.instaLeft > 0 && !def.boss ? Math.max(amount, enemy.health) : amount;
  enemy.hurt = ENEMY_HURT_FLASH;
  const angle = push ? Math.atan2(push.y, push.x) : undefined;
  state.events.push({ type: "hit", pos: { ...at }, target: "enemy", id: enemy.id, precision: kind.how !== "body", angle });
  if (enemy.health > 0 && !def.boss) {
    enemy.stagger = Math.max(enemy.stagger, kind.stagger);
    if (push) {
      const shove = (kind.knockback * KNOCKBACK_RADIUS) / def.radius;
      enemy.pos.x += push.x * shove;
      enemy.pos.y += push.y * shove;
    }
  }
  if (enemy.health <= 0) kill(state, enemy, by, true, kind.how, angle);
}

/** `paid` is false for a nuke: it clears the zombies but only pays its flat bonus. */
function kill(state: SimState, enemy: EnemyState, by: PlayerState | null, paid: boolean, how: KillHow = "body", angle?: number): void {
  const def = enemyDef(enemy.defId);
  const bonus = how === "melee" ? POINTS.meleeBonus : how === "precision" ? POINTS.precisionBonus : 0;
  const points = paid && by ? awardPoints(state, by, def.score + bonus) : 0;
  state.kills += 1;
  if (by) by.kills += 1;
  if (how === "melee") state.stats.meleeKills += 1;
  else if (how === "precision") state.stats.precisionKills += 1;
  if (enemy.defId === "spitter") state.stats.spitterKills += 1;
  state.events.push({ type: "kill", by: by?.id ?? null, id: enemy.id, pos: { ...enemy.pos }, defId: enemy.defId, points, how, angle });
  if (def.boss) bossDown(state, enemy, def.boss);
  if (def.ooze) leavePuddle(state, enemy.pos, def.ooze);
  if (!paid) return;
  if (def.burst) burstZombie(state, enemy, def.burst, by);

  const lastOfRound = state.wave.queue.length === 0 && !state.enemies.some((other) => other !== enemy && other.guard === undefined && other.health > 0 && !isDormant(other));
  if (def.boss) return;
  if (isHoundRound(state.wave.number) && !isFinale(state) && lastOfRound) dropPickup(state, enemy.pos, "maxammo");
  else if (state.dropsThisWave < PICKUPS.maxPerWave && random(state) < def.dropChance) dropPickup(state, enemy.pos);
}

function bossDown(state: SimState, enemy: EnemyState, traits: BossTraits): void {
  const last = enemy.guard === undefined && !traits.keepsGoing;
  if (last) state.egg.stage = "done";
  state.events.push({ type: "bossdown", pos: { ...enemy.pos }, title: traits.title, last, goesOn: traits.keepsGoing || undefined });
  dropPickup(state, enemy.pos, "maxammo");
}

function burstZombie(state: SimState, source: EnemyState, burst: NonNullable<EnemyDefinition["burst"]>, by: PlayerState | null): void {
  state.events.push({ type: "burst", pos: { ...source.pos }, radius: burst.radius });
  for (const other of state.enemies) {
    if (other === source || other.health <= 0) continue;
    const reach = distance(other.pos, source.pos);
    if (reach > burst.radius) continue;
    damageEnemy(state, other, burst.damage * (1 - 0.5 * (reach / burst.radius)), other.pos, null, by);
  }
  for (const player of livePlayers(state)) {
    const away = distance(player.pos, source.pos);
    if (away <= burst.radius && state.status === "playing") {
      damagePlayer(state, player, burst.damage * (1 - 0.5 * (away / burst.radius)), source.pos);
    }
  }
}

export function dropPickup(state: SimState, at: Vec, forced?: PickupKind): void {
  const damaged = state.barricades.some((barricade) => barricade.boards < BARRICADE.boards);
  const entries = (Object.entries(PICKUPS.weights) as [PickupKind, number][]).filter(([kind]) => kind !== "carpenter" || damaged);
  let kind = forced ?? entries[0][0];
  if (!forced) {
    let roll = random(state) * entries.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [candidate, weight] of entries) {
      kind = candidate;
      if (roll < weight) break;
      roll -= weight;
    }
  }
  state.dropsThisWave += 1;
  state.pickups.push({ id: state.nextId++, kind, pos: { ...at }, left: PICKUPS.life });
}

export function popBarrel(state: SimState, barrel: BarrelState, by: PlayerState | null): void {
  // A chain can reach the same barrel twice: blastAt walks a copy of the list.
  if (!state.barrels.includes(barrel)) return;
  state.barrels = state.barrels.filter((other) => other !== barrel);
  state.events.push({ type: "barrel", pos: { ...barrel.pos } });
  blastAt(state, barrel.pos, BARRELS, by, "everyone");
}

export function blastAt(state: SimState, at: Vec, blast: typeof BARRELS | typeof GRENADES, by: PlayerState | null, hurts: "everyone" | "thrower"): void {
  const killsBefore = state.kills;
  for (const enemy of state.enemies) {
    if (enemy.health <= 0) continue;
    const reach = distance(enemy.pos, at);
    if (reach > blast.blastRadius) continue;
    damageEnemy(state, enemy, blast.zombieDamage * (1 - 0.5 * (reach / blast.blastRadius)), enemy.pos, null, by);
  }
  state.stats.blastKills += state.kills - killsBefore;
  for (const player of livePlayers(state)) {
    // A frag hurts the one who threw it and nobody else on the team; a barrel is the ground's and hurts anyone beside it.
    if (hurts === "thrower" && player !== by) continue;
    const away = distance(player.pos, at);
    if (away <= blast.blastRadius && state.status === "playing") {
      damagePlayer(state, player, Math.max(blast.playerFloor, blast.playerDamage * (1 - away / blast.blastRadius)), at);
    }
  }
  for (const other of [...state.barrels]) {
    if (distance(other.pos, at) <= blast.blastRadius) popBarrel(state, other, by);
  }
  state.enemies = state.enemies.filter((enemy) => enemy.health > 0);
}

export function nuke(state: SimState, at: Vec): void {
  state.events.push({ type: "nuke", pos: { ...at } });
  for (const enemy of state.enemies) {
    if (enemy.health <= 0) continue;
    const boss = enemyDef(enemy.defId).boss;
    // A boss is hurt by a blast but never finished by one, and a sleeping one is not touched at all.
    if (boss) {
      if (isDormant(enemy)) continue;
      damageEnemy(state, enemy, enemy.maxHealth * boss.blastShare, enemy.pos, null, null);
      continue;
    }
    enemy.health = 0;
    kill(state, enemy, null, false);
  }
  state.enemies = state.enemies.filter((enemy) => enemy.health > 0);
  awardTeam(state, PICKUPS.nukeBonus);
}
