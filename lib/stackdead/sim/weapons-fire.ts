import { BARRELS, GRENADES, MELEE, POINTS, PRECISION, SPREAD_BLOOM } from "../content";
import { angleDiff, distance, resolveCircleAgainstWalls, segmentCircleHit, segmentWallHit } from "../geometry";
import { muzzleAt } from "../people";
import type { BarrelState, EnemyState, GrenadeState, HeldWeapon, PlayerState, SimState, Vec } from "../types";
import { enemyDef, random, awardPoints, wallAlong, isDormant } from "./core";
import { shatter, breaksFrozen, armorAgainst, damageEnemy, popBarrel, blastAt } from "./damage";
import { canReload, startReload } from "./guns";

/** Shooting, the knife, grenades, and bullets in flight. */

/**
 * The gun is held to the side of the body, so a bullet sent along the aim from the muzzle would miss what the
 * player aimed at. It is sent toward the first thing the aim line from the body meets.
 */
function muzzleShot(state: SimState, player: PlayerState, weaponId: string, range: number): { tip: Vec; heading: number } {
  const { pos, aim } = player;
  const tip = muzzleAt(pos, aim, weaponId);
  const reach = Math.hypot(tip.x - pos.x, tip.y - pos.y);
  const far = { x: pos.x + Math.cos(aim) * range, y: pos.y + Math.sin(aim) * range };
  let nearest = Math.min(1, wallAlong(state, pos, far));
  for (const enemy of state.enemies) {
    if (enemy.health <= 0 || isDormant(enemy)) continue;
    const t = segmentCircleHit(pos, far, enemy.pos, enemyDef(enemy.defId).radius);
    if (t !== null && t < nearest) nearest = t;
  }
  for (const barrel of state.barrels) {
    const t = segmentCircleHit(pos, far, barrel.pos, BARRELS.radius);
    if (t !== null && t < nearest) nearest = t;
  }
  if (nearest >= 1) return { tip, heading: aim };
  const distance = nearest * range;
  // Closer than the muzzle (a zombie at the gun's end, a wall at the shoulder): fire straight and let the first step find it.
  if (distance <= reach + 4) return { tip, heading: aim };
  const at = { x: pos.x + Math.cos(aim) * distance, y: pos.y + Math.sin(aim) * distance };
  return { tip, heading: Math.atan2(at.y - tip.y, at.x - tip.x) };
}

export function fireWeapon(state: SimState, player: PlayerState, weapon: HeldWeapon): void {
  if (player.sinceShot > SPREAD_BLOOM.reset) player.burst = 0;
  const bloom = weapon.pellets > 1 ? 1 : Math.min(1, player.burst / SPREAD_BLOOM.shots);
  player.burst += 1;
  player.sinceShot = 0;
  const shot = muzzleShot(state, player, weapon.id, weapon.range);
  const { tip } = shot;
  const trait = weapon.trait;
  const locked = trait?.lockOn ? lockTarget(state, tip, shot.heading, trait.lockOn, weapon.range) : null;
  const heading = locked ? Math.atan2(locked.pos.y - tip.y, locked.pos.x - tip.x) : shot.heading;
  for (let pellet = 0; pellet < weapon.pellets; pellet += 1) {
    const aimed = trait?.fan !== undefined && weapon.pellets > 1 ? heading + (pellet / (weapon.pellets - 1) - 0.5) * trait.fan : heading;
    const angle = aimed + (random(state) - 0.5) * weapon.spread * bloom;
    state.projectiles.push({
      id: state.nextId++,
      owner: player.id,
      pos: { ...tip },
      from: { ...player.pos },
      vel: { x: Math.cos(angle) * weapon.projectileSpeed, y: Math.sin(angle) * weapon.projectileSpeed },
      damage: weapon.damage,
      travelled: 0,
      maxRange: weapon.range,
      precision: weapon.precision,
      knockback: weapon.knockback,
      stagger: weapon.stagger,
      tint: weapon.look.projectile,
      ...(trait?.pierce ? { pierce: trait.pierce, hitIds: [] } : {}),
      ...(trait?.freeze ? { freeze: trait.freeze } : {}),
      ...(trait?.burn ? { burn: trait.burn } : {}),
      ...(locked ? { precise: true } : {}),
      ...(trait?.shape ? { shape: trait.shape } : {}),
    });
  }
  state.shotsFired += weapon.pellets;
  player.ammo[player.weaponIndex] -= 1;
  player.cooldown = 1 / weapon.fireRate;
  state.events.push({ type: "shot", player: player.id, pos: { ...tip } });
  if (player.ammo[player.weaponIndex] <= 0 && canReload(player, player.weaponIndex)) startReload(state, player, weapon);
}

function lockTarget(state: SimState, tip: Vec, aim: number, cone: number, range: number): EnemyState | null {
  let best: EnemyState | null = null;
  let bestOff = cone;
  for (const enemy of state.enemies) {
    if (enemy.health <= 0 || isDormant(enemy)) continue;
    if (distance(tip, enemy.pos) > range) continue;
    const toward = Math.atan2(enemy.pos.y - tip.y, enemy.pos.x - tip.x);
    const off = Math.abs(angleDiff(aim, toward));
    if (off >= bestOff) continue;
    if (state.walls.some((wall) => segmentWallHit(tip, enemy.pos, wall) !== null)) continue;
    best = enemy;
    bestOff = off;
  }
  return best;
}

export function swingKnife(state: SimState, player: PlayerState): void {
  player.meleeCooldown = MELEE.cooldown;
  player.meleeSwing = MELEE.swingSeconds;
  let target: EnemyState | null = null;
  let nearest = Infinity;
  for (const enemy of state.enemies) {
    if (enemy.health <= 0 || isDormant(enemy)) continue;
    const gap = distance(enemy.pos, player.pos) - enemyDef(enemy.defId).radius - player.radius;
    if (gap > MELEE.reach || gap >= nearest) continue;
    const toward = Math.atan2(enemy.pos.y - player.pos.y, enemy.pos.x - player.pos.x);
    // Inside the zombie's own body the angle means little, so anything touching is always in reach.
    if (Math.abs(angleDiff(player.aim, toward)) > MELEE.cone && gap > 0) continue;
    target = enemy;
    nearest = gap;
  }
  state.events.push({ type: "melee", player: player.id, pos: { ...player.pos }, aim: player.aim, hit: target !== null });
  if (!target) return;
  const away = Math.atan2(target.pos.y - player.pos.y, target.pos.x - player.pos.x);
  const push = { x: Math.cos(away), y: Math.sin(away) };
  state.shotsHit += 1;
  if (breaksFrozen(target, false)) shatter(state, target, push, player, "melee");
  else damageEnemy(state, target, MELEE.damage, target.pos, push, player, { how: "melee", knockback: MELEE.knockback, stagger: MELEE.stagger });
  if (target.health > 0) awardPoints(state, player, POINTS.hit);
  state.enemies = state.enemies.filter((enemy) => enemy.health > 0);
}

export function updateProjectiles(state: SimState, dt: number): void {
  const survivors: SimState["projectiles"] = [];

  for (const shot of state.projectiles) {
    const speed = Math.hypot(shot.vel.x, shot.vel.y);
    const stepLength = Math.min(speed * dt, shot.maxRange - shot.travelled);
    const scale = speed > 0 ? stepLength / speed : 0;
    const from = shot.from ?? shot.pos;
    const to = { x: shot.pos.x + shot.vel.x * scale, y: shot.pos.y + shot.vel.y * scale };
    shot.from = undefined;

    // The nearest thing along this step wins, so a wall shields what is behind it.
    const wallT = wallAlong(state, from, to);

    let targetT = Infinity;
    let hit: EnemyState | null = null;
    for (const enemy of state.enemies) {
      if (enemy.health <= 0 || isDormant(enemy) || shot.hitIds?.includes(enemy.id)) continue;
      const t = segmentCircleHit(from, to, enemy.pos, enemyDef(enemy.defId).radius);
      if (t !== null && t < targetT) {
        targetT = t;
        hit = enemy;
      }
    }

    let barrelT = Infinity;
    let barrelHit: BarrelState | null = null;
    for (const barrel of state.barrels) {
      const t = segmentCircleHit(from, to, barrel.pos, BARRELS.radius);
      if (t !== null && t < barrelT) {
        barrelT = t;
        barrelHit = barrel;
      }
    }

    const by = state.players[shot.owner];
    if (barrelHit && barrelT < wallT && barrelT <= targetT) {
      barrelHit.health -= shot.damage;
      if (barrelHit.health <= 0) popBarrel(state, barrelHit, by);
      continue;
    }
    if (wallT <= targetT && wallT !== Infinity) {
      state.events.push({ type: "wall", pos: { x: from.x + (to.x - from.x) * wallT, y: from.y + (to.y - from.y) * wallT } });
      continue;
    }
    if (hit) {
      const at = { x: from.x + (to.x - from.x) * targetT, y: from.y + (to.y - from.y) * targetT };
      state.shotsHit += 1;
      const dir = { x: shot.vel.x / speed, y: shot.vel.y / speed };
      const def = enemyDef(hit.defId);
      const offCentre = Math.abs((hit.pos.x - from.x) * dir.y - (hit.pos.y - from.y) * dir.x);
      const upClose = shot.travelled + stepLength * targetT < PRECISION.closeRange;
      const precise = offCentre <= def.radius * PRECISION.core || upClose || shot.precise === true;
      if (breaksFrozen(hit, shot.freeze !== undefined)) shatter(state, hit, dir, by, precise ? "precision" : "body");
      else {
        damageEnemy(state, hit, shot.damage * (precise ? shot.precision : 1) * armorAgainst(def, hit, dir), at, dir, by, {
          how: precise ? "precision" : "body",
          knockback: shot.knockback,
          stagger: shot.stagger,
        });
      }
      if (hit.health > 0) {
        awardPoints(state, by, POINTS.hit);
        if (shot.freeze && !def.boss) hit.frozen = shot.freeze;
        if (shot.burn) {
          hit.burning = shot.burn;
          hit.burnBy = by.id;
        }
      }
      if (shot.pierce !== undefined && shot.pierce > 0 && wallT === Infinity) {
        shot.pierce -= 1;
        shot.hitIds = [...(shot.hitIds ?? []), hit.id];
        shot.pos = to;
        shot.travelled += stepLength;
        if (shot.travelled < shot.maxRange) survivors.push(shot);
      }
      continue;
    }

    shot.pos = to;
    shot.travelled += stepLength;
    if (shot.travelled < shot.maxRange) survivors.push(shot);
  }

  state.projectiles = survivors;
  state.enemies = state.enemies.filter((enemy) => enemy.health > 0);
}

export function throwGrenade(state: SimState, player: PlayerState): void {
  player.grenades -= 1;
  player.grenadeCooldown = GRENADES.cooldown;
  const heading = { x: Math.cos(player.aim), y: Math.sin(player.aim) };
  const out = player.radius + GRENADES.radius + 2;
  const pos = { x: player.pos.x + heading.x * out, y: player.pos.y + heading.y * out };
  // Thrown from against a wall it starts inside it: stand it back in the open.
  resolveCircleAgainstWalls(pos, GRENADES.radius, state.walls);
  state.grenades.push({ id: state.nextId++, owner: player.id, pos, vel: { x: heading.x * GRENADES.throwSpeed, y: heading.y * GRENADES.throwSpeed }, fuse: GRENADES.fuse, spin: 0 });
  state.events.push({ type: "throw", player: player.id });
}

export function updateGrenades(state: SimState, dt: number): void {
  if (state.grenades.length === 0) return;
  const slow = Math.exp(-GRENADES.drag * dt);
  const gone: GrenadeState[] = [];
  for (const grenade of state.grenades) {
    grenade.fuse -= dt;
    grenade.vel.x *= slow;
    grenade.vel.y *= slow;
    const wantX = grenade.pos.x + grenade.vel.x * dt;
    const wantY = grenade.pos.y + grenade.vel.y * dt;
    grenade.pos.x = wantX;
    grenade.pos.y = wantY;
    resolveCircleAgainstWalls(grenade.pos, GRENADES.radius, state.walls);
    if (Math.abs(grenade.pos.x - wantX) > 0.01) grenade.vel.x *= -GRENADES.bounce;
    if (Math.abs(grenade.pos.y - wantY) > 0.01) grenade.vel.y *= -GRENADES.bounce;
    grenade.spin += Math.hypot(grenade.vel.x, grenade.vel.y) * dt * 0.05;
    if (grenade.fuse <= 0) gone.push(grenade);
  }
  for (const grenade of gone) {
    state.grenades = state.grenades.filter((other) => other !== grenade);
    state.events.push({ type: "blast", pos: { ...grenade.pos }, radius: GRENADES.blastRadius });
    blastAt(state, grenade.pos, GRENADES, state.players[grenade.owner], "thrower");
  }
}
