import { BARRICADE, BITE, HASTE } from "../content";
import { flowDirection, type FlowField } from "../flow";
import { angleDiff, distance, resolveCircleAgainstWalls, segmentClear } from "../geometry";
import type { Barricade, EnemyDefinition, EnemyState, LeapTraits, ScreamTraits, StompTraits, SpitTraits, PlayerState, SimState, Vec, Wall } from "../types";
import { roundDamage } from "../waves";
import { dash, hitRing, sleepGuardian, updateBoss } from "./boss";
import { enemyDef, isDown, nearestPlayer, rectCentre, rectDistance, roomOpen, boardsAt, isDormant } from "./core";
import { damagePlayer } from "./damage";
import { flowFor, enemySolids } from "./solids";
import { pickSpawn, summon } from "./spawn";

/** How ordinary zombies walk, bite, spit, leap, stomp, scream and tear down windows. */

const DIRECT_RANGE = 260;
const TURN_RATE = 9;
const INTERRUPTED_WAIT = 1.5;
const LEAN = 0.15;
const LEAN_RANGE = 90;
const STUCK_SECONDS = 6;
const STUCK_RADIUS = 30;
const STUCK_MIN_DISTANCE = 180;
const GATE_REACH = 10;

function gateAt(state: SimState, enemy: EnemyState, radius: number): Barricade | null {
  for (const barricade of state.arena.barricades ?? []) {
    if (boardsAt(state, barricade.id) <= 0) continue;
    if (rectDistance(enemy.pos, barricade.rect) > radius + GATE_REACH) continue;
    const centre = rectCentre(barricade.rect);
    const outside = (enemy.pos.x - centre.x) * barricade.normal.x + (enemy.pos.y - centre.y) * barricade.normal.y > 0;
    if (outside) return barricade;
  }
  return null;
}

export function updateEnemies(state: SimState, dt: number): void {
  if (state.enemies.length === 0) return;
  // The path map is only built once something awake needs it.
  let field: FlowField | undefined;
  const solids = enemySolids(state);

  for (const enemy of state.enemies) {
    const def = enemyDef(enemy.defId);
    const player = nearestPlayer(state, enemy.pos);
    if (!player) return;
    enemy.hurt = Math.max(0, enemy.hurt - dt);
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);
    if (enemy.haste) enemy.haste = Math.max(0, enemy.haste - dt);
    if (enemy.frozen || enemy.stagger > 0) {
      enemy.strike = 0;
      enemy.spitWind = 0;
      interrupt(enemy);
      if (enemy.frozen) enemy.frozen = Math.max(0, enemy.frozen - dt);
      else enemy.stagger = Math.max(0, enemy.stagger - dt);
      continue;
    }
    if (def.boss && updateBoss(state, enemy, player, def, def.boss, solids, dt)) {
      enemy.strike = 0;
      if (state.status !== "playing") return;
      continue;
    }
    if (enemy.strike > 0) {
      turnToward(enemy, Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x), dt);
      enemy.strike -= dt;
      if (enemy.strike > 0) continue;
      enemy.strike = 0;
      biteLands(state, enemy, def);
      if (state.status !== "playing") return;
      continue;
    }

    if (def.spit && updateSpitter(state, enemy, player, def, def.spit, dt, solids)) continue;
    if ((def.leap || def.stomp || def.scream) && updateSpecial(state, enemy, player, def, dt, solids)) {
      enemy.breaching = undefined;
      if (state.status !== "playing") return;
      continue;
    }

    const dx = player.pos.x - enemy.pos.x;
    const dy = player.pos.y - enemy.pos.y;
    const dist = Math.hypot(dx, dy);
    const reach = def.radius + player.radius + def.attackRange;

    const gate = dist > reach ? gateAt(state, enemy, def.radius) : null;
    enemy.breaching = gate?.id;
    if (gate) {
      const centre = rectCentre(gate.rect);
      turnToward(enemy, Math.atan2(centre.y - enemy.pos.y, centre.x - enemy.pos.x), dt);
      if (enemy.cooldown <= 0) tearBoard(state, gate, enemy);
      continue;
    }

    let heading = Math.atan2(dy, dx);
    if (dist > DIRECT_RANGE || !segmentClear(enemy.pos, player.pos, def.radius, solids)) {
      field ??= flowFor(state, dt);
      const way = flowDirection(field, enemy.pos);
      if (way) heading = Math.atan2(way.y, way.x);
    }
    if (dist > reach + LEAN_RANGE) heading += (((enemy.id * 37) % 7) - 3) * (LEAN / 3);
    turnToward(enemy, heading, dt);

    if (dist > reach) {
      const rage = def.boss && enemy.act ? def.boss.rage.speed ** enemy.act.phase : 1;
      const speed = def.moveSpeed * rage * (enemy.pace ?? 1) * (enemy.haste ? HASTE.mult : 1);
      enemy.pos.x += Math.cos(enemy.facing) * speed * dt;
      enemy.pos.y += Math.sin(enemy.facing) * speed * dt;
    } else if (enemy.cooldown <= 0) {
      // In reach: rear back. The next bite is counted from here, so a player who stands still is bitten as often as ever.
      enemy.strike = biteWindup(def);
      enemy.cooldown = 1 / def.fireRate;
      state.events.push({ type: "bitewind", id: enemy.id, defId: enemy.defId, pos: { ...enemy.pos } });
    }
  }
  separateEnemies(state, solids);
  freeStuckZombies(state, dt);
}

function updateSpitter(state: SimState, enemy: EnemyState, player: PlayerState, def: EnemyDefinition, spit: SpitTraits, dt: number, solids: Wall[]): boolean {
  enemy.spitCooldown = Math.max(0, (enemy.spitCooldown ?? 0) - dt);
  const dist = distance(enemy.pos, player.pos);
  const toward = Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x);
  if (enemy.spitWind) {
    turnToward(enemy, toward, dt);
    enemy.spitWind -= dt;
    if (enemy.spitWind > 0) return true;
    enemy.spitWind = 0;
    const out = def.radius + spit.radius;
    state.spits.push({
      id: state.nextId++,
      pos: { x: enemy.pos.x + Math.cos(toward) * out, y: enemy.pos.y + Math.sin(toward) * out },
      vel: { x: Math.cos(toward) * spit.speed, y: Math.sin(toward) * spit.speed },
      left: spit.range * 1.4,
      damage: spit.damage,
      radius: spit.radius,
    });
    state.events.push({ type: "spit", id: enemy.id, pos: { ...enemy.pos }, angle: toward });
    return true;
  }
  if (dist <= def.radius + player.radius + def.attackRange) return false;
  if (dist > spit.range || !segmentClear(enemy.pos, player.pos, spit.radius, solids)) return false;
  if (enemy.spitCooldown <= 0) {
    enemy.spitWind = spit.windup;
    enemy.spitCooldown = spit.every;
    turnToward(enemy, toward, dt);
    state.events.push({ type: "spitwind", id: enemy.id, pos: { ...enemy.pos }, angle: toward });
    return true;
  }
  if (dist > spit.hold) return false;
  turnToward(enemy, toward, dt);
  return true;
}

function blow(state: SimState, base: number): number {
  return Math.round(base * roundDamage(state.wave.number));
}

/** It waits before trying again, or a heavy gun would only make it use the move more. */
function interrupt(enemy: EnemyState): void {
  if (!enemy.move) return;
  enemy.move = undefined;
  enemy.skillIn = Math.max(enemy.skillIn ?? 0, INTERRUPTED_WAIT);
}

function turnToward(enemy: EnemyState, toward: number, dt: number): void {
  enemy.facing += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, angleDiff(enemy.facing, toward)));
}

function updateSpecial(state: SimState, enemy: EnemyState, player: PlayerState, def: EnemyDefinition, dt: number, solids: Wall[]): boolean {
  const toward = Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x);
  const away = distance(enemy.pos, player.pos);
  if (def.leap) return updateLeap(state, enemy, player, def, def.leap, toward, away, dt, solids);
  if (def.stomp) return updateStomp(state, enemy, player, def.stomp, toward, away, dt);
  return def.scream !== undefined && updateScream(state, enemy, player, def.scream, toward, away, dt, solids);
}

function updateLeap(state: SimState, enemy: EnemyState, player: PlayerState, def: EnemyDefinition, leap: LeapTraits, toward: number, away: number, dt: number, solids: Wall[]): boolean {
  const move = enemy.move;
  if (move?.mode === "wind") {
    enemy.facing = move.heading;
    move.left -= dt;
    if (move.left <= 0) {
      move.mode = "go";
      move.left = leap.seconds;
    }
    return true;
  }
  if (move?.mode === "go") {
    const crashed = dash(state, enemy, move, leap.speed, blow(state, leap.damage), solids, dt);
    move.left -= dt;
    if (crashed || move.left <= 0) {
      enemy.move = undefined;
      enemy.skillIn = leap.every;
      enemy.stagger = 0.7;
    }
    return true;
  }
  enemy.skillIn = Math.max(0, (enemy.skillIn ?? leap.every * 0.5) - dt);
  if (enemy.skillIn <= 0 && away >= leap.minRange && away <= leap.range && segmentClear(enemy.pos, player.pos, def.radius, solids)) {
    enemy.move = { mode: "wind", left: leap.windup, heading: toward, struck: false };
    enemy.facing = toward;
    state.events.push({ type: "leapwind", pos: { ...enemy.pos } });
    return true;
  }
  return false;
}

function updateStomp(state: SimState, enemy: EnemyState, player: PlayerState, stomp: StompTraits, toward: number, away: number, dt: number): boolean {
  const move = enemy.move;
  if (move?.mode === "wind") {
    turnToward(enemy, toward, dt);
    move.left -= dt;
    if (move.left > 0) return true;
    hitRing(state, enemy, stomp.radius, blow(state, stomp.damage));
    enemy.move = undefined;
    enemy.skillIn = stomp.every;
    enemy.stagger = stomp.winded;
    return true;
  }
  enemy.skillIn = Math.max(0, (enemy.skillIn ?? stomp.every * 0.5) - dt);
  if (enemy.skillIn <= 0 && away <= stomp.radius * 0.8 + player.radius) {
    enemy.move = { mode: "wind", left: stomp.windup, heading: toward, struck: false };
    state.events.push({ type: "slamwind", pos: { ...enemy.pos } });
    return true;
  }
  return false;
}

function updateScream(state: SimState, enemy: EnemyState, player: PlayerState, scream: ScreamTraits, toward: number, away: number, dt: number, solids: Wall[]): boolean {
  const move = enemy.move;
  if (move?.mode === "wind") {
    turnToward(enemy, toward, dt);
    move.left -= dt;
    if (move.left > 0) return true;
    enemy.move = undefined;
    enemy.skillIn = scream.every;
    summon(state, enemy, scream.adds, () => "walker");
    for (const other of state.enemies) {
      if (other !== enemy && other.health > 0 && !isDormant(other) && distance(other.pos, enemy.pos) <= scream.radius) other.haste = scream.hasteSeconds;
    }
    state.events.push({ type: "scream", pos: { ...enemy.pos }, radius: scream.radius });
    return true;
  }
  enemy.skillIn = Math.max(0, (enemy.skillIn ?? scream.every * 0.3) - dt);
  const sees = away <= scream.range && segmentClear(enemy.pos, player.pos, 6, solids);
  if (sees && enemy.skillIn <= 0) {
    enemy.move = { mode: "wind", left: scream.windup, heading: toward, struck: false };
    state.events.push({ type: "roar", pos: { ...enemy.pos } });
    return true;
  }
  if (sees && away <= scream.hold) {
    turnToward(enemy, toward, dt);
    return true;
  }
  return false;
}

export function biteWindup(def: EnemyDefinition): number {
  return def.biteWindup ?? BITE.windup;
}

function biteLands(state: SimState, enemy: EnemyState, def: EnemyDefinition): void {
  const player = nearestPlayer(state, enemy.pos);
  if (!player) return;
  const hit = distance(enemy.pos, player.pos) <= def.radius + player.radius + def.attackRange + BITE.grace;
  const angle = Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x);
  state.events.push({ type: "bite", id: enemy.id, pos: { ...enemy.pos }, angle, hit });
  if (hit) damagePlayer(state, player, def.boss ? def.damage : blow(state, def.damage), enemy.pos);
}

function tearBoard(state: SimState, barricade: Barricade, by: EnemyState): void {
  const entry = state.barricades.find((candidate) => candidate.id === barricade.id);
  if (!entry || entry.boards <= 0) return;
  entry.boards -= 1;
  entry.fix = 0;
  by.cooldown = BARRICADE.tearSeconds;
  state.events.push({ type: "board", pos: rectCentre(barricade.rect), kind: entry.boards === 0 ? "gone" : "tear" });
}

function inYard(state: SimState, pos: Vec): boolean {
  return !state.arena.rooms.some(({ rect }) => pos.x >= rect.x && pos.x <= rect.x + rect.w && pos.y >= rect.y && pos.y <= rect.y + rect.h);
}

/**
 * Last resort for a zombie the steering cannot free: without it one stuck zombie would hold a round open for
 * good. It can circle at full speed, so distance is what counts. Queueing for a boarded window is not stuck.
 */
function freeStuckZombies(state: SimState, dt: number): void {
  const windowsHold = (state.arena.barricades ?? []).some((barricade) => boardsAt(state, barricade.id) > 0 && roomOpen(state, barricade.room));
  for (const enemy of state.enemies) {
    const def = enemyDef(enemy.defId);
    // The boss is never carried off to a window: where it stands is where the fight is.
    // A guardian that cannot get anywhere goes back to sleep instead, so the rounds it holds are let go.
    if (def.boss && !enemy.guard) continue;
    if (isDormant(enemy)) continue;
    const waiting = windowsHold && inYard(state, enemy.pos);
    const near = nearestPlayer(state, enemy.pos);
    const outOfReach = near === null || distance(enemy.pos, near.pos) > STUCK_MIN_DISTANCE;
    if (waiting || !outOfReach || !enemy.anchor || distance(enemy.pos, enemy.anchor) > STUCK_RADIUS) {
      enemy.anchor = { ...enemy.pos };
      enemy.stuck = 0;
      continue;
    }
    enemy.stuck = (enemy.stuck ?? 0) + dt;
    if (enemy.stuck < STUCK_SECONDS) continue;
    const place = def.boss ? state.arena.egg?.guardians?.find((guardian) => guardian.id === enemy.guard) : undefined;
    enemy.stuck = 0;
    if (place) {
      sleepGuardian(enemy, place);
      continue;
    }
    const at = pickSpawn(state);
    enemy.pos = { ...at };
    resolveCircleAgainstWalls(enemy.pos, def.radius, state.walls);
    enemy.anchor = { ...enemy.pos };
  }
}

function separateEnemies(state: SimState, solids: Wall[]): void {
  const { enemies } = state;
  for (let i = 0; i < enemies.length; i += 1) {
    const a = enemies[i];
    const ra = enemyDef(a.defId).radius;
    for (let j = i + 1; j < enemies.length; j += 1) {
      const b = enemies[j];
      const min = ra + enemyDef(b.defId).radius;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      if (Math.abs(dx) >= min || Math.abs(dy) >= min) continue;
      const dist = Math.hypot(dx, dy);
      if (dist >= min) continue;
      // Exactly stacked: separate along a fixed axis rather than divide by zero.
      const nx = dist > 1e-6 ? dx / dist : 1;
      const ny = dist > 1e-6 ? dy / dist : 0;
      // A sleeping guardian stays on its fuse: whoever touches it is the one pushed.
      const gap = min - dist;
      const aShare = isDormant(a) ? 0 : isDormant(b) ? 1 : 0.5;
      a.pos.x -= nx * gap * aShare;
      a.pos.y -= ny * gap * aShare;
      b.pos.x += nx * gap * (1 - aShare);
      b.pos.y += ny * gap * (1 - aShare);
    }
    for (const player of state.players) {
      if (isDown(player)) continue;
      const dx = a.pos.x - player.pos.x;
      const dy = a.pos.y - player.pos.y;
      const dist = Math.hypot(dx, dy);
      const min = ra + player.radius;
      if (dist < min && dist > 1e-6 && !isDormant(a)) {
        a.pos.x = player.pos.x + (dx / dist) * min;
        a.pos.y = player.pos.y + (dy / dist) * min;
      }
    }
  }
  for (const enemy of enemies) resolveCircleAgainstWalls(enemy.pos, enemyDef(enemy.defId).radius, solids);
}
