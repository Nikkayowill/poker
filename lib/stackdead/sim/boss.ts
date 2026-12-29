import { BOSS } from "../content";
import { distance, lineOfSight, resolveCircleAgainstWalls } from "../geometry";
import type { BossAct, BossTraits, EnemyDefinition, EnemyState, GuardianPlace, PlayerState, SimState, Wall } from "../types";
import { enemyDef, livePlayers, roomOpen } from "./core";
import { damagePlayer, dropPickup } from "./damage";
import { summon } from "./spawn";

/** The bosses' own moves. `updateBoss` is their state machine. */

/** Runs along a fixed heading, hurting whoever it meets once. True when a wall stopped it. */
export function dash(state: SimState, enemy: EnemyState, run: { heading: number; struck: boolean }, speed: number, damage: number, solids: Wall[], dt: number): boolean {
  const { radius } = enemyDef(enemy.defId);
  const wantX = enemy.pos.x + Math.cos(run.heading) * speed * dt;
  const wantY = enemy.pos.y + Math.sin(run.heading) * speed * dt;
  enemy.pos.x = wantX;
  enemy.pos.y = wantY;
  resolveCircleAgainstWalls(enemy.pos, radius, solids);
  const crashed = Math.hypot(enemy.pos.x - wantX, enemy.pos.y - wantY) > 0.5;
  if (!run.struck) {
    const struck = livePlayers(state).filter((target) => distance(enemy.pos, target.pos) <= radius + target.radius + BOSS.chargeReach);
    run.struck = struck.length > 0;
    for (const target of struck) damagePlayer(state, target, damage, enemy.pos);
  }
  return crashed;
}

/** Hurts everyone in sight between `inner` and `radius` of it. */
export function hitRing(state: SimState, enemy: EnemyState, radius: number, damage: number, inner = -Infinity): void {
  for (const caught of livePlayers(state)) {
    const gap = distance(enemy.pos, caught.pos);
    if (gap > inner + caught.radius && gap <= radius + caught.radius && lineOfSight(enemy.pos, caught.pos, state.walls)) damagePlayer(state, caught, damage, enemy.pos);
  }
  state.events.push({ type: "slam", pos: { ...enemy.pos }, radius });
}

export function sleepGuardian(enemy: EnemyState, place: GuardianPlace): void {
  enemy.pos = { ...place.spawn };
  enemy.stagger = 0;
  enemy.strike = 0;
  if (enemy.act) {
    enemy.act.mode = "dormant";
    enemy.act.left = 0;
    enemy.act.struck = false;
    // It will not wake again until the player has left its wake radius, or it would wake and sleep in a loop.
    enemy.act.rearm = true;
  }
}

function slamRadius(base: number, phase: number): number {
  return base * (1 + 0.2 * phase);
}

function windUp(state: SimState, enemy: EnemyState, act: BossAct, traits: BossTraits, heading: number): void {
  act.mode = "windup";
  act.left = traits.windup;
  act.heading = heading;
  act.struck = false;
  enemy.facing = heading;
  state.events.push({ type: "charge", pos: { ...enemy.pos } });
}

export function updateBoss(state: SimState, enemy: EnemyState, player: PlayerState, def: EnemyDefinition, traits: BossTraits, solids: Wall[], dt: number): boolean {
  const act = enemy.act;
  if (!act) return false;
  const toPlayer = Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x);
  const away = distance(enemy.pos, player.pos);

  if (act.mode === "dormant") {
    const place = enemy.guard === undefined ? undefined : state.arena.egg?.guardians?.find((guardian) => guardian.id === enemy.guard);
    if (place) {
      if (act.rearm) {
        if (away > place.wake) act.rearm = false;
        return true;
      }
      if (away > place.wake || away < def.radius + player.radius || !roomOpen(state, place.room) || !lineOfSight(enemy.pos, player.pos, state.walls)) return true;
    } else {
      const room = state.arena.egg?.boss?.room;
      if (room !== undefined && !roomOpen(state, room)) return true;
    }
    act.mode = "walk";
    if (enemy.guard !== undefined) enemy.cooldown = Math.max(enemy.cooldown, 1);
    if (!act.woke) {
      act.woke = true;
      state.events.push({ type: "bosswake", pos: { ...enemy.pos }, title: traits.title });
    }
    return true;
  }

  const phase = traits.rage.at.filter((share) => enemy.health / enemy.maxHealth <= share).length;
  if (phase > act.phase) {
    act.phase = phase;
    act.nextRoar = 0;
    state.events.push({ type: "rage", pos: { ...enemy.pos }, phase });
    dropPickup(state, enemy.pos, "maxammo");
  }
  const calmer = traits.rage.cooldown ** act.phase;

  if (act.mode === "walk" && traits.script) return runScript(state, enemy, def, traits, traits.script, toPlayer, away, calmer, dt);
  if (act.mode === "walk") {
    act.nextRoar -= dt;
    act.nextCharge -= dt;
    const slam = traits.slam;
    if (slam) {
      act.nextSlam = (act.nextSlam ?? slam.every * 0.6) - dt;
      if (act.nextSlam <= 0 && away <= slamRadius(slam.radius, act.phase) + player.radius) {
        act.mode = "slam";
        act.left = slam.windup;
        // Fixed now, so the ring the player steps out of is the ring that hits.
        act.slamRadius = slamRadius(slam.radius, act.phase);
        state.events.push({ type: "slamwind", pos: { ...enemy.pos } });
        return true;
      }
    }
    if (act.nextRoar <= 0) {
      act.mode = "roar";
      act.left = traits.roarSeconds;
      state.events.push({ type: "roar", pos: { ...enemy.pos } });
      return true;
    }
    if (act.nextCharge <= 0 && away > BOSS.chargeMinRange) {
      act.chain = (traits.chain ?? 1) - 1 + (traits.chain !== undefined && act.phase >= traits.rage.at.length ? 1 : 0);
      windUp(state, enemy, act, traits, toPlayer);
      return true;
    }
    return false;
  }

  act.left -= dt;
  if (act.mode === "roar") {
    enemy.facing = toPlayer;
    if (act.left > 0) return true;
    const [usual, late] = traits.addKinds ?? ["walker", "armored"];
    const { callKinds } = traits;
    summon(state, enemy, (traits.adds + traits.rage.adds * act.phase) * state.players.length, (n) =>
      callKinds ? callKinds[(n + act.phase) % callKinds.length] : act.phase >= 2 && n % 2 === 1 ? late : usual,
    );
    act.mode = "walk";
    act.nextRoar = traits.roarEvery * calmer;
    return true;
  }
  if (act.mode === "slam" && traits.slam) {
    const radius = act.slamRadius ?? slamRadius(traits.slam.radius, act.phase);
    if (act.echoIn !== undefined && traits.quake) {
      act.echoIn -= dt;
      if (act.echoIn > 0) return true;
      hitRing(state, enemy, act.echoOuter ?? traits.quake.outer, traits.quake.damage, radius);
      act.echoIn = undefined;
      act.echoOuter = undefined;
    } else {
      if (act.left > 0) return true;
      hitRing(state, enemy, radius, traits.slam.damage);
      if (traits.quake) {
        act.echoIn = traits.quake.echo;
        act.echoOuter = slamRadius(traits.quake.outer, act.phase);
        return true;
      }
    }
    act.mode = "walk";
    act.nextSlam = traits.slam.every * calmer;
    enemy.stagger = traits.slam.winded;
    return true;
  }
  if (act.mode === "windup") {
    enemy.facing = act.heading;
    if (act.left <= 0) {
      act.mode = "charge";
      act.left = act.pounce ? (act.landIn ?? traits.chargeSeconds) : traits.chargeSeconds;
    }
    return true;
  }

  const crashed = dash(state, enemy, act, traits.chargeSpeed, traits.chargeDamage, solids, dt);
  if (!crashed && act.left <= 0 && (act.chain ?? 0) > 0) {
    act.chain = (act.chain ?? 0) - 1;
    windUp(state, enemy, act, traits, toPlayer);
    return true;
  }
  if (crashed || act.left <= 0) {
    if (act.pounce && traits.pounce) {
      hitRing(state, enemy, slamRadius(traits.pounce.radius, act.phase), traits.pounce.damage);
      act.pounce = false;
    }
    act.mode = "walk";
    act.nextCharge = traits.chargeEvery * calmer;
    enemy.stagger = traits.winded;
  }
  return true;
}

function runScript(state: SimState, enemy: EnemyState, def: EnemyDefinition, traits: BossTraits, script: NonNullable<BossTraits["script"]>, toPlayer: number, away: number, calmer: number, dt: number): boolean {
  const act = enemy.act;
  if (!act) return false;
  act.beat = (act.beat ?? script.gap) - dt;
  if (act.beat > 0) return false;
  const turn = act.step ?? 0;
  act.step = turn + 1;
  act.beat = script.gap * calmer;
  let move = script.moves[turn % script.moves.length];
  // From right on top of the player a pounce would be a bite: quake instead.
  if (move === "pounce" && (!traits.pounce || away < def.radius + 50)) move = "quake";
  enemy.facing = toPlayer;
  if (move === "pounce") {
    act.chain = 0;
    act.pounce = true;
    act.landIn = Math.max(0.25, Math.min(traits.chargeSeconds, away / traits.chargeSpeed));
    windUp(state, enemy, act, traits, toPlayer);
  } else if (move === "quake" && traits.slam) {
    act.mode = "slam";
    act.left = traits.slam.windup;
    act.slamRadius = slamRadius(traits.slam.radius, act.phase);
    act.echoIn = undefined;
    state.events.push({ type: "slamwind", pos: { ...enemy.pos } });
  } else {
    act.mode = "roar";
    act.left = traits.roarSeconds;
    state.events.push({ type: "roar", pos: { ...enemy.pos } });
  }
  return true;
}
