import { BARRELS, BARRICADE, GRENADES, HORDE, PLAYER, POINTS } from "../content";
import { ARENA } from "../farm";
import { resolveCircleAgainstWalls } from "../geometry";
import type { Arena, SimState } from "../types";
import { weaponAt } from "../weapons";
import { MAX_PLAYERS, SPAWN_OFFSETS, wallsWithDoors } from "./core";
import { spawnEnemy } from "./spawn";

/** A new run. */

export function createState(
  seed: number,
  arena: Arena = ARENA,
  loadout: string[] = PLAYER.startingWeapons,
  playerCount = 1,
): SimState {
  if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > MAX_PLAYERS) throw new Error(`A run has 1 to ${MAX_PLAYERS} players, not ${playerCount}`);
  if (loadout.length === 0) throw new Error("A loadout needs at least one weapon");
  const weapons = loadout.map((id) => weaponAt(id, 0));
  const state: SimState = {
    arena,
    walls: wallsWithDoors(arena, []),
    time: 0,
    status: "playing",
    wave: { number: 0, queue: [], spawnIn: 0, breakLeft: HORDE.startDelay },
    barricades: (arena.barricades ?? []).map((barricade) => ({ id: barricade.id, boards: BARRICADE.boards, fix: 0 })),
    doorsOpen: [],
    // A map with no generator has its machines running from the start; on one with a generator they are dead until it runs.
    power: arena.egg === undefined,
    secret: false,
    box: null,
    logs: [],
    egg: { fuses: [], stage: "hunting", left: 0, spawnIn: 0, bossRisen: false },
    instaLeft: 0,
    doubleLeft: 0,
    dropsThisWave: 0,
    players: [],
    loadout: [...loadout],
    enemies: [],
    projectiles: [],
    grenades: [],
    spits: [],
    puddles: [],
    pickups: [],
    barrels: (arena.barrels ?? []).map((pos, home) => ({ id: home + 1, home, pos: { ...pos }, health: BARRELS.health })),
    events: [],
    score: 0,
    kills: 0,
    stats: { meleeKills: 0, precisionKills: 0, blastKills: 0, spitterKills: 0, flawlessStreak: 0, bestFlawless: 0, damageAtRoundStart: 0, packed: false },
    shotsFired: 0,
    shotsHit: 0,
    damageTaken: 0,
    rng: seed >>> 0,
    nextId: (arena.barrels?.length ?? 0) + 1,
  };
  for (let id = 0; id < playerCount; id += 1) {
    const pos = { x: arena.playerSpawn.x + SPAWN_OFFSETS[id].x, y: arena.playerSpawn.y + SPAWN_OFFSETS[id].y };
    resolveCircleAgainstWalls(pos, PLAYER.radius, state.walls);
    state.players.push({
      id,
      points: POINTS.start,
      score: 0,
      kills: 0,
      baseHealth: PLAYER.maxHealth,
      bleedLeft: 0,
      revive: 0,
      out: false,
      pos,
      aim: 0,
      health: PLAYER.maxHealth,
      maxHealth: PLAYER.maxHealth,
      radius: PLAYER.radius,
      moveSpeed: PLAYER.moveSpeed,
      weaponIndex: 0,
      weaponIds: [...loadout],
      tiers: loadout.map(() => 0),
      perks: [],
      ammo: weapons.map((weapon) => weapon.magazineSize),
      reserve: weapons.map((weapon) => weapon.reserve),
      interactHeld: false,
      reloadLeft: 0,
      cooldown: 0,
      burst: 0,
      sinceShot: 99,
      hurt: 0,
      sinceHurt: 99,
      meleeCooldown: 0,
      meleeSwing: 0,
      grenades: GRENADES.start,
      grenadeCooldown: 0,
      moving: false,
    });
  }
  // Placing guardians must not use up the run's own random rolls.
  for (const place of arena.egg?.guardians ?? []) {
    const rolls = state.rng;
    spawnEnemy(state, place.enemy, place.spawn, 0);
    state.rng = rolls;
    state.enemies[state.enemies.length - 1].guard = place.id;
  }
  return state;
}
