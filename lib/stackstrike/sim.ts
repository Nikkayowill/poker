import { mulberry32Step } from "@/lib/seeded-random";
import { TOWN_ARENA } from "./town";
import { ARENA, BARRELS, BARRICADE, BITE, BOSS, BOX, BURN, ENEMIES, FINALE, GRENADES, HASTE, HORDE, LOCKDOWN, MELEE, OPERATORS, PACK, PERKS, PICKUPS, POINTS, PRECISION, PUDDLES, REGEN, REVIVE, SHOP, SPREAD_BLOOM, WEAPONS } from "./content";
import { buildFlow, flowDirection, type FlowField } from "./flow";
import {
  distance,
  lineOfSight,
  resolveCircleAgainstWalls,
  segmentCircleHit,
  segmentClear,
  segmentWallHit,
} from "./geometry";
import { cellOf, navGridFor } from "./pathfinding";
import { muzzleAt } from "./people";
import type {
  Arena,
  BarrelState,
  Barricade,
  BossTraits,
  EnemyDefinition,
  EnemyState,
  GrenadeState,
  GuardianPlace,
  LeapTraits,
  OozeTraits,
  ScreamTraits,
  SpitState,
  StompTraits,
  SpitTraits,
  HeldWeapon,
  KillHow,
  LoreLog,
  PickupKind,
  PlayerInput,
  PlayerState,
  Rect,
  SecretRoom,
  SimState,
  Vec,
  Wall,
  WallBuy,
  WeaponDefinition,
} from "./types";
import { isSpecial, weaponAt } from "./weapons";
import { crowdLimit, isHoundRound, paceJitter, roundDamage, roundHealth, roundPace, spawnInterval, waveQueue } from "./waves";

/**
 * The whole fight, with no Phaser in it, so it can be tested and later
 * replayed or checked on the server. `step` mutates the state it is given:
 * the scene calls it 60 times a second and a fresh copy each time would only
 * feed the garbage collector.
 *
 * Rounds of zombies come into the yard and crowd the boarded windows. They tear
 * the boards off one by one and climb in; the player shoots them, puts the
 * boards back, and spends points on guns, ammo and doors.
 */

export const STEP_SECONDS = 1 / 60;

const WEAPON_SWAP_DELAY = 0.15;
const PLAYER_HURT_FLASH = 0.15;
export const ENEMY_HURT_FLASH = 0.1;
/** Movement input above this counts as walking. */
const MOVING_THRESHOLD = 0.1;
/** A zombie this close with a clear line walks straight at the player instead of following the map. */
const DIRECT_RANGE = 260;
/** How fast a zombie turns to face where it is going, per second. */
const TURN_RATE = 9;
/** Seconds a leaper, brute or screamer waits to try again after its move was knocked off. */
const INTERRUPTED_WAIT = 1.5;
/** The "which way" map is rebuilt when the player changes cell, or at least this often. */
const FLOW_REFRESH = 0.25;
/** A zombie of this radius is shoved the weapon's full `knockback`; bigger ones are shoved less, smaller ones more. */
const KNOCKBACK_RADIUS = 13;
/** Zombies lean a little to one side or the other (each its own way), so two meeting head-on slide past instead of standing off. */
const LEAN = 0.15;
/** Only far from the player: close in, a zombie heads straight at them. */
const LEAN_RANGE = 90;
/** A zombie that stays within STUCK_RADIUS of one spot this long, while not yet in reach of the player, is stuck and gets moved to a spawn. */
const STUCK_SECONDS = 6;
const STUCK_RADIUS = 30;
/** Zombies closer than this are in the fight, where a jam is just a crowd waiting its turn, so they are never moved. */
const STUCK_MIN_DISTANCE = 180;
/** How near a zombie must get to a window to start tearing it. */
const GATE_REACH = 10;

/** Most people in one run. */
export const MAX_PLAYERS = 4;

/** Where each player starts, relative to the arena's spawn: side by side, not stacked. */
const SPAWN_OFFSETS: readonly Vec[] = [
  { x: 0, y: 0 },
  { x: 40, y: 0 },
  { x: -40, y: 0 },
  { x: 0, y: 40 },
];

export const NO_INPUT: PlayerInput = {
  move: { x: 0, y: 0 },
  aim: 0,
  fire: false,
  reload: false,
  interact: false,
  selectWeapon: null,
  melee: false,
};

export function createState(
  seed: number,
  operatorId = "vanguard",
  arena: Arena = ARENA,
  /** The guns carried to start with. Defaults to the operator's own. */
  loadout: string[] = OPERATORS[operatorId]?.startingWeapons ?? [],
  /** How many people are in the run, 1 to 4. Each starts with the same guns, a little apart. */
  playerCount = 1,
): SimState {
  if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > MAX_PLAYERS) throw new Error(`A run has 1 to ${MAX_PLAYERS} players, not ${playerCount}`);
  const operator = OPERATORS[operatorId];
  if (!operator) throw new Error(`Unknown operator ${operatorId}`);
  if (loadout.length === 0) throw new Error("A loadout needs at least one weapon");
  const weapons = loadout.map(weaponDef);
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
    endedAt: null,
    rng: seed >>> 0,
    nextId: (arena.barrels?.length ?? 0) + 1,
  };
  for (let id = 0; id < playerCount; id += 1) {
    const pos = { x: arena.playerSpawn.x + SPAWN_OFFSETS[id].x, y: arena.playerSpawn.y + SPAWN_OFFSETS[id].y };
    resolveCircleAgainstWalls(pos, operator.radius, state.walls);
    state.players.push({
      id,
      points: POINTS.start,
      score: 0,
      kills: 0,
      baseHealth: operator.maxHealth,
      bleedLeft: 0,
      revive: 0,
      out: false,
      pos,
      aim: 0,
      health: operator.maxHealth,
      maxHealth: operator.maxHealth,
      radius: operator.radius,
      moveSpeed: operator.moveSpeed,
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
  // Each guardian is asleep on its fuse from the first second.
  // Placing them takes no random rolls from the run's own sequence. They do take the first ids.
  for (const place of arena.egg?.guardians ?? []) {
    const rolls = state.rng;
    spawnEnemy(state, place.enemy, place.spawn, 0);
    state.rng = rolls;
    state.enemies[state.enemies.length - 1].guard = place.id;
  }
  return state;
}

/** The arena's walls plus every door that has not been opened. A new list each time, since the path map is cached by it. */
export function wallsWithDoors(arena: Arena, open: readonly string[]): Wall[] {
  const shut = (arena.doors ?? []).filter((door) => !open.includes(door.id)).map((door) => door.rect);
  return [...arena.walls, ...shut];
}

export function weaponDef(id: string): WeaponDefinition {
  const weapon = WEAPONS[id];
  if (!weapon) throw new Error(`Unknown weapon ${id}`);
  return weapon;
}

export function enemyDef(id: string): EnemyDefinition {
  const enemy = ENEMIES[id];
  if (!enemy) throw new Error(`Unknown enemy ${id}`);
  return enemy;
}

/** The gun in the given slot, as the player has it: upgraded or not. */
export function heldWeapon(player: PlayerState, index: number): HeldWeapon {
  return weaponAt(player.weaponIds[index], player.tiers[index] ?? 0, player.perks);
}

export function currentWeapon(player: PlayerState): HeldWeapon {
  return heldWeapon(player, player.weaponIndex);
}

/** A player is down once their health is gone. Zombies leave them alone and they can do nothing. */
export function isDown(player: PlayerState): boolean {
  return player.health <= 0;
}

/** The players still on their feet. */
export function livePlayers(state: SimState): PlayerState[] {
  return state.players.filter((player) => !isDown(player));
}

/** The player still up who is closest to `from`, or null when everyone is down. */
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

function random(state: SimState): number {
  const [next, value] = mulberry32Step(state.rng);
  state.rng = next;
  return value;
}

/** Points are doubled while Double Points lasts. They add to the score for the run as well as the player's wallet. */
function awardPoints(state: SimState, player: PlayerState, amount: number): number {
  const earned = amount * (state.doubleLeft > 0 ? 2 : 1);
  player.points += earned;
  player.score += earned;
  state.score += earned;
  return earned;
}

/** A reward for the whole party: every player is paid the full amount, down or not. Returns what each was paid. */
function awardTeam(state: SimState, amount: number): number {
  let earned = 0;
  for (const player of state.players) earned = awardPoints(state, player, amount);
  return earned;
}

/**
 * One tick. `inputs[i]` is what player `i` is doing; a player with no entry (a dropped connection, say) stands still.
 */
export function step(state: SimState, inputs: readonly PlayerInput[], dt: number = STEP_SECONDS): void {
  state.events.length = 0;
  if (state.status !== "playing") return;
  state.time += dt;
  state.instaLeft = Math.max(0, state.instaLeft - dt);
  state.doubleLeft = Math.max(0, state.doubleLeft - dt);

  const solids = playerSolids(state);
  // A window being rebuilt by anyone keeps its progress, and so does a player being revived; what nobody is working on starts over.
  const work: Work = { repairing: new Set(), reviving: new Set() };
  for (const player of state.players) updatePlayer(state, player, inputs[player.id] ?? NO_INPUT, dt, solids, work);
  for (const barricade of state.barricades) if (!work.repairing.has(barricade.id)) barricade.fix = 0;
  updateDowned(state, work, dt);
  if (state.secret) {
    // The world outside holds still while the player is in the secret room.
    updateBox(state, dt);
    updateProjectiles(state, dt);
    updateGrenades(state, dt);
    return;
  }
  updateWaves(state, dt);
  updateStatuses(state, dt);
  updateEnemies(state, dt);
  updateProjectiles(state, dt);
  updateGrenades(state, dt);
  updateSpits(state, dt);
  updatePuddles(state, dt);
  updatePickups(state, dt);
  updateLockdown(state, dt);
}

/* ----------------------------------------------------------------- player */

/** What the players are in the middle of this step, so progress is kept for what someone is at and dropped for the rest. */
interface Work {
  repairing: Set<string>;
  reviving: Set<number>;
}

/**
 * A player who is down bleeds, unless a teammate is at them. Bled out they are out until the next round, and zombies
 * go on ignoring them either way.
 */
function updateDowned(state: SimState, work: Work, dt: number): void {
  for (const player of state.players) {
    if (!isDown(player) || player.out) continue;
    if (work.reviving.has(player.id)) continue;
    player.revive = 0;
    player.bleedLeft -= dt;
    if (player.bleedLeft > 0) continue;
    player.bleedLeft = 0;
    player.out = true;
    state.events.push({ type: "bleedout", player: player.id, pos: { x: player.pos.x, y: player.pos.y } });
  }
}

/** A teammate's hands get a player up with some health back, and the wounds start to close again. */
function revivePlayer(state: SimState, by: PlayerState, player: PlayerState): void {
  player.health = player.maxHealth * REVIVE.health;
  player.revive = 0;
  player.bleedLeft = 0;
  player.sinceHurt = 0;
  player.interactHeld = false;
  state.events.push({ type: "revive", player: by.id, target: player.id, pos: { x: player.pos.x, y: player.pos.y } });
}

/** A player who bled out comes back at the start of a round beside the party, with the starting guns and no perks. */
function respawnPlayer(state: SimState, player: PlayerState): void {
  const anchor = livePlayers(state)[0];
  if (!anchor) return;
  const angle = player.id * 1.7;
  player.pos = { x: anchor.pos.x + Math.cos(angle) * RESPAWN_RING, y: anchor.pos.y + Math.sin(angle) * RESPAWN_RING };
  resolveCircleAgainstWalls(player.pos, player.radius, playerSolids(state));
  player.maxHealth = player.baseHealth;
  player.health = player.baseHealth;
  player.perks = [];
  player.weaponIds = [...state.loadout];
  player.tiers = state.loadout.map(() => 0);
  player.weaponIndex = 0;
  state.loadout.forEach((id, slot) => {
    const weapon = weaponDef(id);
    player.ammo[slot] = weapon.magazineSize;
    player.reserve[slot] = weapon.reserve;
  });
  player.ammo.length = state.loadout.length;
  player.reserve.length = state.loadout.length;
  player.grenades = GRENADES.start;
  player.reloadLeft = 0;
  player.cooldown = WEAPON_SWAP_DELAY;
  player.sinceHurt = 99;
  player.bleedLeft = 0;
  player.revive = 0;
  player.out = false;
  state.events.push({ type: "respawn", player: player.id, pos: { x: player.pos.x, y: player.pos.y } });
}

/** How far from the player they were standing that a respawned player lands. */
const RESPAWN_RING = 44;

function updatePlayer(state: SimState, player: PlayerState, input: PlayerInput, dt: number, solids: Wall[], work: Work): void {
  player.hurt = Math.max(0, player.hurt - dt);
  player.cooldown = Math.max(0, player.cooldown - dt);
  player.sinceShot += dt;
  player.sinceHurt += dt;
  player.meleeCooldown = Math.max(0, player.meleeCooldown - dt);
  player.meleeSwing = Math.max(0, player.meleeSwing - dt);
  player.grenadeCooldown = Math.max(0, player.grenadeCooldown - dt);
  if (isDown(player)) {
    player.moving = false;
    player.interactHeld = false;
    return;
  }
  player.aim = input.aim;
  // Out of reach of the zombies for a few seconds and the wounds close up.
  if (player.sinceHurt > REGEN.delay) player.health = Math.min(player.maxHealth, player.health + REGEN.perSecond * dt);

  const wanted = input.selectWeapon;
  if (wanted !== null && wanted >= 0 && wanted < player.weaponIds.length && wanted !== player.weaponIndex) {
    // A gun that is cooling keeps cooling while it is put away, so swapping does not reset it.
    if (currentWeapon(player).trait?.cooldown && player.reloadLeft > 0) {
      player.coolStash = { slot: player.weaponIndex, id: player.weaponIds[player.weaponIndex], until: state.time + player.reloadLeft };
    }
    player.weaponIndex = wanted;
    player.reloadLeft = 0;
    player.cooldown = WEAPON_SWAP_DELAY;
    const stash = player.coolStash;
    if (stash && stash.slot === wanted && stash.id === player.weaponIds[wanted]) {
      const left = stash.until - state.time;
      if (left > 0) player.reloadLeft = left;
      else player.ammo[wanted] = heldWeapon(player, wanted).magazineSize;
      player.coolStash = undefined;
    }
  }

  // Diagonals are normalised so they are no faster than straight lines; a
  // half-tilted stick keeps its partial speed.
  let mx = input.move.x;
  let my = input.move.y;
  const length = Math.hypot(mx, my);
  if (length > 1) {
    mx /= length;
    my /= length;
  }
  player.moving = Math.hypot(mx, my) > MOVING_THRESHOLD;
  player.pos.x += mx * player.moveSpeed * dt;
  player.pos.y += my * player.moveSpeed * dt;
  resolveCircleAgainstWalls(player.pos, player.radius, solids);

  interactWithNearby(state, player, input.interact, dt, work);
  if (input.melee && player.meleeCooldown <= 0) swingKnife(state, player);
  if (input.grenade && player.grenadeCooldown <= 0 && player.grenades > 0) throwGrenade(state, player);

  const weapon = currentWeapon(player);
  const index = player.weaponIndex;

  const cool = weapon.trait?.cooldown;
  // A gun with no reload that has run dry cools down, even if it was put away empty and picked up again.
  if (cool && player.reloadLeft <= 0 && player.ammo[index] < 1) {
    player.reloadLeft = cool.lock;
    state.events.push({ type: "overheat" });
  }
  if (player.reloadLeft > 0) {
    player.reloadLeft -= dt;
    if (player.reloadLeft <= 0) {
      player.reloadLeft = 0;
      if (cool) player.ammo[index] = weapon.magazineSize;
      else {
        const taken = Math.min(weapon.magazineSize - player.ammo[index], player.reserve[index]);
        player.ammo[index] += taken;
        player.reserve[index] -= taken;
      }
    }
    return;
  }
  // Left alone for a moment, it fills back up by itself.
  if (cool && player.sinceShot > COOL_IDLE) player.ammo[index] = Math.min(weapon.magazineSize, player.ammo[index] + cool.regen * dt);

  if (input.reload && canReload(player, index)) {
    startReload(state, player, weapon);
    return;
  }

  if (input.fire && player.cooldown <= 0) {
    if (player.ammo[index] <= 0) {
      if (canReload(player, index)) startReload(state, player, weapon);
      else {
        // Nothing left to load: the hammer falls on an empty chamber, once a beat and not once a tick.
        player.cooldown = DRY_CLICK_GAP;
        state.events.push({ type: "dry", player: player.id });
      }
      return;
    }
    fireWeapon(state, player, weapon);
  }
}

/** Seconds a no-reload gun must sit unfired before it starts to fill back up. */
const COOL_IDLE = 0.35;

/** Seconds between clicks while the trigger is held on an empty gun. */
const DRY_CLICK_GAP = 0.4;

function canReload(player: PlayerState, index: number): boolean {
  const weapon = heldWeapon(player, index);
  if (weapon.trait?.cooldown) return false;
  return player.ammo[index] < weapon.magazineSize && player.reserve[index] > 0;
}

function startReload(state: SimState, player: PlayerState, weapon: WeaponDefinition): void {
  player.reloadLeft = weapon.reloadDuration;
  state.events.push({ type: "reload", player: player.id });
}

/**
 * Where a shot leaves the drawn gun and which way it flies from there. The gun is held out to the side of the
 * body, so a bullet sent along the aim line from the muzzle would miss what the player aimed at. It is sent
 * toward the first thing the aim line from the body meets instead, so what you point at is what you hit.
 */
function muzzleShot(state: SimState, player: PlayerState, weaponId: string, range: number): { tip: Vec; heading: number } {
  const { pos, aim } = player;
  const tip = muzzleAt(pos, aim, weaponId);
  const reach = Math.hypot(tip.x - pos.x, tip.y - pos.y);
  const far = { x: pos.x + Math.cos(aim) * range, y: pos.y + Math.sin(aim) * range };
  let nearest = 1;
  for (const wall of state.walls) {
    const t = segmentWallHit(pos, far, wall);
    if (t !== null && t < nearest) nearest = t;
  }
  for (const enemy of state.enemies) {
    if (enemy.health <= 0 || isDormant(enemy)) continue;
    const t = segmentCircleHit(pos, far, enemy.pos, enemyDef(enemy.defId).radius);
    if (t !== null && t < nearest) nearest = t;
  }
  for (const barrel of state.barrels) {
    const t = segmentCircleHit(pos, far, barrel.pos, BARRELS.radius);
    if (t !== null && t < nearest) nearest = t;
  }
  // Nothing in the way: the bullet flies as far as the aim line goes, side by side with it.
  if (nearest >= 1) return { tip, heading: aim };
  const distance = nearest * range;
  // Closer than the muzzle (a zombie at the gun's end, a wall at the shoulder): fire straight and let the first step find it.
  if (distance <= reach + 4) return { tip, heading: aim };
  const at = { x: pos.x + Math.cos(aim) * distance, y: pos.y + Math.sin(aim) * distance };
  return { tip, heading: Math.atan2(at.y - tip.y, at.x - tip.x) };
}

function fireWeapon(state: SimState, player: PlayerState, weapon: HeldWeapon): void {
  if (player.sinceShot > SPREAD_BLOOM.reset) player.burst = 0;
  const bloom = weapon.pellets > 1 ? 1 : Math.min(1, player.burst / SPREAD_BLOOM.shots);
  player.burst += 1;
  player.sinceShot = 0;
  const shot = muzzleShot(state, player, weapon.id, weapon.range);
  const { tip } = shot;
  const trait = weapon.trait;
  // A lock-on gun bends its shot to the head of the zombie nearest the aim.
  const locked = trait?.lockOn ? lockTarget(state, tip, shot.heading, trait.lockOn, weapon.range) : null;
  const heading = locked ? Math.atan2(locked.pos.y - tip.y, locked.pos.x - tip.x) : shot.heading;
  for (let pellet = 0; pellet < weapon.pellets; pellet += 1) {
    const aimed = trait?.fan !== undefined && weapon.pellets > 1 ? heading + (pellet / (weapon.pellets - 1) - 0.5) * trait.fan : heading;
    const angle = aimed + (random(state) - 0.5) * weapon.spread * bloom;
    state.projectiles.push({
      id: state.nextId++,
      owner: player.id,
      pos: { x: tip.x, y: tip.y },
      from: { x: player.pos.x, y: player.pos.y },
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
  state.events.push({ type: "shot", from: "player", player: player.id, pos: { x: tip.x, y: tip.y } });
  if (player.ammo[player.weaponIndex] <= 0 && canReload(player, player.weaponIndex)) startReload(state, player, weapon);
}

/** The zombie nearest the aim, within `cone` radians either side of it and in clear sight, or null. */
function lockTarget(state: SimState, tip: Vec, aim: number, cone: number, range: number): EnemyState | null {
  let best: EnemyState | null = null;
  let bestOff = cone;
  for (const enemy of state.enemies) {
    if (enemy.health <= 0 || isDormant(enemy)) continue;
    if (distance(tip, enemy.pos) > range) continue;
    const toward = Math.atan2(enemy.pos.y - tip.y, enemy.pos.x - tip.x);
    const off = Math.abs(Math.atan2(Math.sin(toward - aim), Math.cos(toward - aim)));
    if (off >= bestOff) continue;
    if (state.walls.some((wall) => segmentWallHit(tip, enemy.pos, wall) !== null)) continue;
    best = enemy;
    bestOff = off;
  }
  return best;
}

/** A frozen zombie breaks and dies the moment anything but Mr. Freeze hits it. The kill is scored the way that hit would have been. */
function shatter(state: SimState, enemy: EnemyState, push: Vec | null, by: PlayerState, how: KillHow): void {
  enemy.frozen = 0;
  state.events.push({ type: "shatter", pos: { x: enemy.pos.x, y: enemy.pos.y }, id: enemy.id });
  damageEnemy(state, enemy, enemy.health, enemy.pos, push, by, { how, knockback: 0, stagger: 0 });
}

/** Frozen solid and not by Mr. Freeze's own shot: whatever hits it now breaks it. The Foreman never froze. */
function breaksFrozen(enemy: EnemyState, byFreeze: boolean): boolean {
  return (enemy.frozen ?? 0) > 0 && !byFreeze && !enemyDef(enemy.defId).boss;
}

/** Fire eats at what it set alight. Frozen zombies are handled in `updateEnemies`, where they stand still. */
function updateStatuses(state: SimState, dt: number): void {
  let any = false;
  for (const enemy of state.enemies) {
    if ((enemy.burning ?? 0) <= 0 || enemy.health <= 0) continue;
    enemy.burning = Math.max(0, (enemy.burning ?? 0) - dt);
    any = true;
    damageEnemy(state, enemy, BURN.perSecond * dt, enemy.pos, null, enemy.burnBy === undefined ? null : state.players[enemy.burnBy], { how: "body", knockback: 0, stagger: 0 });
  }
  if (any) state.enemies = state.enemies.filter((enemy) => enemy.health > 0);
}

/**
 * The knife: the nearest zombie in front and within `MELEE.reach` takes a heavy hit that armor does not
 * stop. It swings whether or not anything is there, and cannot swing again for a moment.
 */
function swingKnife(state: SimState, player: PlayerState): void {
  player.meleeCooldown = MELEE.cooldown;
  player.meleeSwing = MELEE.swingSeconds;
  let target: EnemyState | null = null;
  let nearest = Infinity;
  for (const enemy of state.enemies) {
    // A sleeping guardian is not there to hit: shots and the knife pass it by.
    if (enemy.health <= 0 || isDormant(enemy)) continue;
    const gap = distance(enemy.pos, player.pos) - enemyDef(enemy.defId).radius - player.radius;
    if (gap > MELEE.reach || gap >= nearest) continue;
    const toward = Math.atan2(enemy.pos.y - player.pos.y, enemy.pos.x - player.pos.x);
    const off = Math.atan2(Math.sin(toward - player.aim), Math.cos(toward - player.aim));
    // Inside the zombie's own body the angle means little, so anything touching is always in reach.
    if (Math.abs(off) > MELEE.cone && gap > 0) continue;
    target = enemy;
    nearest = gap;
  }
  state.events.push({ type: "melee", player: player.id, pos: { x: player.pos.x, y: player.pos.y }, aim: player.aim, hit: target !== null });
  if (!target) return;
  const away = Math.atan2(target.pos.y - player.pos.y, target.pos.x - player.pos.x);
  const hurt = { x: target.pos.x, y: target.pos.y };
  state.shotsHit += 1;
  if (breaksFrozen(target, false)) shatter(state, target, { x: Math.cos(away), y: Math.sin(away) }, player, "melee");
  else damageEnemy(state, target, MELEE.damage, hurt, { x: Math.cos(away), y: Math.sin(away) }, player, { how: "melee", knockback: MELEE.knockback, stagger: MELEE.stagger });
  if (target.health > 0) awardPoints(state, player, POINTS.hit);
  state.enemies = state.enemies.filter((enemy) => enemy.health > 0);
}

/** The run is lost once the last player goes down. */
function damagePlayer(state: SimState, player: PlayerState, amount: number, at: Vec): void {
  if (isDown(player)) return;
  player.health -= amount;
  player.hurt = PLAYER_HURT_FLASH;
  player.sinceHurt = 0;
  state.damageTaken += amount;
  state.events.push({ type: "hit", pos: { x: at.x, y: at.y }, target: "player", player: player.id });
  if (player.health <= 0) {
    player.health = 0;
    player.bleedLeft = REVIVE.bleedSeconds;
    player.revive = 0;
    state.events.push({ type: "down", player: player.id });
    if (state.players.every(isDown)) {
      state.status = "dead";
      state.endedAt = state.time;
      state.events.push({ type: "dead" });
    }
  }
}

/* ------------------------------------------------------- windows and shops */

export function rectCentre(rect: Rect): Vec {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

/** How far a point is from a rectangle: 0 inside it. */
export function rectDistance(point: Vec, rect: Rect): number {
  const dx = Math.max(rect.x - point.x, 0, point.x - (rect.x + rect.w));
  const dy = Math.max(rect.y - point.y, 0, point.y - (rect.y + rect.h));
  return Math.hypot(dx, dy);
}

/** True once the player can get at this room: it is the one they start in, or they have paid for the door to it. */
export function roomOpen(state: SimState, roomId: string): boolean {
  const { arena } = state;
  if (arena.startRoom === undefined || arena.startRoom === roomId) return true;
  return (arena.doors ?? []).some((door) => door.opens === roomId && state.doorsOpen.includes(door.id));
}

/** The windows zombies are coming to: those of rooms that are open. */
export function activeBarricades(state: SimState): Barricade[] {
  return (state.arena.barricades ?? []).filter((barricade) => roomOpen(state, barricade.room));
}

export function boardsAt(state: SimState, id: string): number {
  return state.barricades.find((barricade) => barricade.id === id)?.boards ?? 0;
}

/** A window cannot be rebuilt with a zombie standing in it or right up against it. */
function zombieAtWindow(state: SimState, barricade: Barricade): boolean {
  return state.enemies.some((enemy) => rectDistance(enemy.pos, barricade.rect) < enemyDef(enemy.defId).radius + 8);
}

export type InteractionKind = "revive" | "repair" | "gun" | "ammo" | "grenade" | "door" | "pack" | "perk" | "log" | "fuse" | "generator" | "exit" | "portal" | "box";

/** What the use control would do right now, for the prompt on screen. */
export interface Interaction {
  kind: InteractionKind;
  id: string;
  /** Short words for the prompt, without the price. */
  label: string;
  /** Points it costs; 0 for a repair. */
  cost: number;
  affordable: boolean;
  /** Set when what is in the way is the power, not the price. */
  locked?: "power" | "fuses" | "owner";
  pos: Vec;
}

/** What a refill of the gun in `slot` costs at this wall: more for an upgraded gun. */
function ammoPrice(player: PlayerState, slot: number, base: number): number {
  const weapon = heldWeapon(player, slot);
  return weapon.tier > 0 ? Math.round(base * weapon.upgrade.ammoCostMult) : base;
}

function describeBuy(player: PlayerState, buy: WallBuy): Interaction {
  const at = player.weaponIds.indexOf(buy.weaponId);
  if (at < 0) {
    const weapon = weaponDef(buy.weaponId);
    return { kind: "gun", id: buy.id, label: weapon.name, cost: buy.cost, affordable: player.points >= buy.cost, pos: buy.pos };
  }
  const weapon = heldWeapon(player, at);
  const cost = ammoPrice(player, at, buy.ammoCost);
  const full = player.ammo[at] >= weapon.magazineSize && player.reserve[at] >= weapon.reserve;
  return { kind: "ammo", id: buy.id, label: `${weapon.name} ammo`, cost, affordable: !full && player.points >= cost, pos: buy.pos };
}

/** What the box offers now: a spin, a gun to take, or nothing while it spins. */
function describeBox(state: SimState, player: PlayerState, secret: SecretRoom): Interaction {
  const pos = secret.box.face;
  const box = state.box;
  if (!box) return { kind: "box", id: "box", label: "Mystery Box", cost: secret.boxCost, affordable: player.points >= secret.boxCost, pos };
  if (box.rolling > 0) return { kind: "box", id: "box", label: "Spinning", cost: 0, affordable: false, pos };
  // The gun is held out for whoever paid for the spin.
  if (box.owner !== player.id) return { kind: "box", id: "box", label: "Someone else's gun", cost: 0, affordable: false, locked: "owner", pos };
  return { kind: "box", id: "box", label: `Take the ${weaponDef(box.gun).name}`, cost: 0, affordable: true, pos };
}

/** The nearest thing the player can use where they stand: a gun on the wall, a door, or a window to rebuild. */
export function interactionFor(state: SimState, player: PlayerState): Interaction | null {
  const { arena } = state;
  if (isDown(player)) return null;
  // A teammate bleeding beside you comes before everything else.
  let downed: PlayerState | null = null;
  for (const other of state.players) {
    if (other === player || !isDown(other) || other.out) continue;
    if (distance(player.pos, other.pos) <= REVIVE.reach && (!downed || distance(player.pos, other.pos) < distance(player.pos, downed.pos))) downed = other;
  }
  if (downed) return { kind: "revive", id: String(downed.id), label: "Revive", cost: 0, affordable: true, pos: downed.pos };
  let best: { score: number; item: Interaction } | null = null;
  const consider = (score: number, item: Interaction): void => {
    if (!best || score < best.score) best = { score, item };
  };
  for (const buy of arena.buys ?? []) {
    if (!roomOpen(state, buy.room)) continue;
    const away = distance(player.pos, buy.pos);
    if (away <= SHOP.reach) consider(away, describeBuy(player, buy));
  }
  for (const crate of arena.grenadeBuys ?? []) {
    if (!roomOpen(state, crate.room)) continue;
    const away = distance(player.pos, crate.pos);
    if (away > SHOP.reach) continue;
    const full = player.grenades >= GRENADES.carry;
    consider(away, { kind: "grenade", id: crate.id, label: full ? "Frags full" : "Frag grenade", cost: full ? 0 : GRENADES.cost, affordable: !full && player.points >= GRENADES.cost, pos: crate.pos });
  }
  const deadMachine = (kind: InteractionKind, id: string, pos: Vec): Interaction => ({ kind, id, label: "Needs power", cost: 0, affordable: false, locked: "power", pos });
  for (const machine of arena.packs ?? []) {
    if (!roomOpen(state, machine.room)) continue;
    const held = currentWeapon(player);
    // One upgrade per gun: a gun that has had it is not offered again, and a box gun is past it.
    if (held.tier > 0 || isSpecial(held)) continue;
    const away = distance(player.pos, machine.pos);
    if (away > SHOP.reach) continue;
    consider(away, state.power ? { kind: "pack", id: machine.id, label: `${PACK.label} ${held.upgrade.name}`, cost: machine.cost, affordable: player.points >= machine.cost, pos: machine.pos } : deadMachine("pack", machine.id, machine.pos));
  }
  for (const machine of arena.perks ?? []) {
    if (!roomOpen(state, machine.room) || player.perks.includes(machine.perk)) continue;
    const away = distance(player.pos, machine.pos);
    if (away > SHOP.reach) continue;
    const perk = PERKS[machine.perk];
    const price = state.power ? perk.cost : perk.earlyCost ?? perk.cost;
    consider(away, state.power || perk.earlyCost !== undefined ? { kind: "perk", id: machine.id, label: perk.name, cost: price, affordable: player.points >= price, pos: machine.pos } : deadMachine("perk", machine.id, machine.pos));
  }
  for (const log of arena.logs ?? []) {
    if (!roomOpen(state, log.room)) continue;
    const away = distance(player.pos, log.pos);
    if (away <= SHOP.reach) consider(away, { kind: "log", id: log.id, label: `Read ${log.title}`, cost: 0, affordable: true, pos: log.pos });
  }
  const egg = arena.egg;
  if (egg) {
    for (const fuse of egg.fuses) {
      if (state.egg.fuses.includes(fuse.id) || !roomOpen(state, fuse.room) || fuseGuarded(state, fuse.id)) continue;
      const away = distance(player.pos, fuse.pos);
      if (away <= SHOP.reach) consider(away, { kind: "fuse", id: fuse.id, label: "Take the fuse", cost: 0, affordable: true, pos: fuse.pos });
    }
    const gen = egg.generator;
    if (state.egg.stage === "hunting" && roomOpen(state, gen.room) && distance(player.pos, gen.pos) <= SHOP.reach) {
      const have = state.egg.fuses.length;
      const ready = have >= egg.fuses.length;
      consider(distance(player.pos, gen.pos), {
        kind: "generator",
        id: "generator",
        label: ready ? "Install the fuses: power on, lockdown starts" : `Generator needs fuses ${have}/${egg.fuses.length}`,
        cost: 0,
        affordable: ready,
        locked: ready ? undefined : "fuses",
        pos: gen.pos,
      });
    }
  }
  // Once the story is finished the bus will take you out of the valley. Walking away from it keeps the rounds going.
  if (egg?.exit && state.egg.stage === "done" && roomOpen(state, egg.exit.room)) {
    const away = distance(player.pos, egg.exit.pos);
    if (away <= SHOP.reach) consider(away, { kind: "exit", id: "exit", label: "Leave the valley", cost: 0, affordable: true, pos: egg.exit.pos });
  }
  for (const door of arena.doors ?? []) {
    if (state.doorsOpen.includes(door.id)) continue;
    const away = rectDistance(player.pos, door.rect);
    if (away > SHOP.reach) continue;
    if (door.needsPower && !state.power) consider(away, deadMachine("door", door.id, rectCentre(door.rect)));
    else consider(away, { kind: "door", id: door.id, label: door.label, cost: door.cost, affordable: player.points >= door.cost, pos: rectCentre(door.rect) });
  }
  const secret = arena.secret;
  if (secret) {
    if (state.secret) {
      const backAway = distance(player.pos, secret.back);
      if (backAway <= SHOP.reach) consider(backAway, { kind: "portal", id: "back", label: "Step back through", cost: 0, affordable: true, pos: secret.back });
      const boxAway = distance(player.pos, secret.box.pos);
      if (boxAway <= SHOP.reach + 12) consider(boxAway, describeBox(state, player, secret));
    } else if (state.egg.stage === "done" && roomOpen(state, secret.portalRoom)) {
      // The portal opens in the ring once the Foreman is dead.
      const away = distance(player.pos, secret.portal);
      if (away <= SHOP.reach) consider(away, { kind: "portal", id: "in", label: "Step into the portal", cost: 0, affordable: true, pos: secret.portal });
    }
  }
  for (const barricade of arena.barricades ?? []) {
    if (boardsAt(state, barricade.id) >= BARRICADE.boards || !roomOpen(state, barricade.room)) continue;
    const away = rectDistance(player.pos, barricade.rect);
    if (away > player.radius + BARRICADE.reach || zombieAtWindow(state, barricade)) continue;
    consider(away, { kind: "repair", id: barricade.id, label: "Rebuild", cost: 0, affordable: true, pos: rectCentre(barricade.rect) });
  }
  return best ? (best as { item: Interaction }).item : null;
}

/**
 * The use control. Held next to a window it puts boards back; pressed next to a
 * gun on the wall or a door it spends points (once per press).
 */
function interactWithNearby(state: SimState, player: PlayerState, held: boolean, dt: number, work: Work): void {
  const pressed = held && !player.interactHeld;
  player.interactHeld = held;
  const target = held ? interactionFor(state, player) : null;
  if (!target) return;

  if (target.kind === "revive") {
    const downed = state.players[Number(target.id)];
    work.reviving.add(downed.id);
    downed.revive += dt;
    if (downed.revive >= REVIVE.seconds) revivePlayer(state, player, downed);
    return;
  }
  if (target.kind === "repair") {
    const barricade = state.barricades.find((entry) => entry.id === target.id);
    if (!barricade) return;
    work.repairing.add(barricade.id);
    barricade.fix += dt;
    if (barricade.fix >= BARRICADE.fixSeconds) {
      barricade.fix = 0;
      barricade.boards = Math.min(BARRICADE.boards, barricade.boards + 1);
      awardPoints(state, player, POINTS.board);
      state.events.push({ type: "board", pos: target.pos, kind: "fix" });
    }
    return;
  }
  if (!pressed) return;
  if (!target.affordable) {
    state.events.push({ type: "denied", player: player.id, pos: target.pos, reason: target.locked ?? "points" });
    return;
  }
  player.points -= target.cost;
  if (target.kind === "portal") {
    enterPortal(state, target.id === "in");
    return;
  }
  if (target.kind === "box") {
    spinBox(state, player, target.pos);
    return;
  }
  if (target.kind === "log") {
    readLog(state, target.id);
    return;
  }
  if (target.kind === "fuse") {
    takeFuse(state, target.id, target.pos);
    return;
  }
  if (target.kind === "generator") {
    startLockdown(state);
    return;
  }
  if (target.kind === "exit") {
    leaveValley(state);
    return;
  }
  if (target.kind === "perk") {
    buyPerk(state, player, target.id, target.pos);
    return;
  }
  if (target.kind === "pack") {
    packHeldGun(state, player, target.pos);
    return;
  }
  if (target.kind === "grenade") player.grenades = Math.min(GRENADES.carry, player.grenades + 1);
  else if (target.kind === "door") openDoor(state, target.id);
  else buyGun(state, player, target.id, target.kind === "ammo");
  state.events.push({ type: "buy", player: player.id, pos: target.pos, what: target.kind === "door" ? "door" : target.kind });
}

/** In through the portal in the lair, or back out through the one in the room. The whole party goes together, standing side by side. */
function enterPortal(state: SimState, entering: boolean): void {
  const secret = state.arena.secret;
  if (!secret) return;
  const to = entering ? secret.arrive : secret.returnTo;
  state.secret = entering;
  // A gun left out on the box is gone once the party leaves.
  if (!entering && state.box) state.box = null;
  const solids = playerSolids(state);
  for (const player of state.players) {
    const from = { x: player.pos.x, y: player.pos.y };
    const side = (player.id - (state.players.length - 1) / 2) * PORTAL_SPACING;
    player.pos = { x: to.x + side, y: to.y };
    resolveCircleAgainstWalls(player.pos, player.radius, solids);
    player.cooldown = WEAPON_SWAP_DELAY;
    state.events.push({ type: "portal", player: player.id, from, to: { x: player.pos.x, y: player.pos.y }, inside: entering });
  }
}

/** How far apart the party lands after a portal. */
const PORTAL_SPACING = 28;

/** A spin costs points and the gun it lands on is the player's to take; a gun on offer is taken free. */
function spinBox(state: SimState, player: PlayerState, at: Vec): void {
  const secret = state.arena.secret;
  if (!secret) return;
  const box = state.box;
  if (box && box.rolling > 0) return;
  if (box) {
    takeBoxGun(state, player, box.gun, secret.box.pos);
    state.box = null;
    return;
  }
  // Never the guns already in hand, unless the player holds every one of them.
  const fresh = secret.guns.filter((id) => !player.weaponIds.includes(id));
  const pool = fresh.length > 0 ? fresh : secret.guns;
  const gun = pool[Math.floor(random(state) * pool.length)];
  state.box = { owner: player.id, gun, rolling: BOX.spinSeconds, offer: BOX.offerSeconds };
  state.events.push({ type: "boxspin", pos: { x: at.x, y: at.y }, seconds: BOX.spinSeconds });
}

/** The spin runs out and the gun is held out; if nobody takes it in time it goes. */
function updateBox(state: SimState, dt: number): void {
  const box = state.box;
  const secret = state.arena.secret;
  if (!box || !secret) return;
  if (box.rolling > 0) {
    box.rolling = Math.max(0, box.rolling - dt);
    if (box.rolling === 0) state.events.push({ type: "boxland", pos: { ...secret.box.pos }, gun: box.gun, name: weaponDef(box.gun).name });
    return;
  }
  box.offer -= dt;
  if (box.offer <= 0) {
    state.events.push({ type: "boxtake", player: box.owner, pos: { ...secret.box.pos }, gun: box.gun, name: weaponDef(box.gun).name, taken: false });
    state.box = null;
  }
}

/** The gun comes full, and takes the place of the one in hand when both slots are used. */
function takeBoxGun(state: SimState, player: PlayerState, gunId: string, at: Vec): void {
  const weapon = weaponDef(gunId);
  const owned = player.weaponIds.indexOf(gunId);
  const slot = owned >= 0 ? owned : player.weaponIds.length < gunSlots(player) ? player.weaponIds.length : player.weaponIndex;
  player.weaponIds[slot] = gunId;
  player.tiers[slot] = 0;
  player.ammo[slot] = weapon.magazineSize;
  player.reserve[slot] = weapon.reserve;
  player.weaponIndex = slot;
  player.reloadLeft = 0;
  player.cooldown = WEAPON_SWAP_DELAY;
  state.events.push({ type: "boxtake", player: player.id, pos: { x: at.x, y: at.y }, gun: gunId, name: weapon.name, taken: true });
}

function buyGun(state: SimState, player: PlayerState, buyId: string, ammoOnly: boolean): void {
  const buy = (state.arena.buys ?? []).find((entry) => entry.id === buyId);
  if (!buy) return;
  const owned = player.weaponIds.indexOf(buy.weaponId);
  if (ammoOnly && owned >= 0) {
    const held = heldWeapon(player, owned);
    player.ammo[owned] = held.magazineSize;
    player.reserve[owned] = held.reserve;
    return;
  }
  // A third gun takes the place of the one in hand, and comes as bought: the upgrade stays with the old gun.
  const weapon = weaponDef(buy.weaponId);
  const slot = player.weaponIds.length < gunSlots(player) ? player.weaponIds.length : player.weaponIndex;
  player.weaponIds[slot] = buy.weaponId;
  player.tiers[slot] = 0;
  player.ammo[slot] = weapon.magazineSize;
  player.reserve[slot] = weapon.reserve;
  player.weaponIndex = slot;
  player.reloadLeft = 0;
  player.cooldown = WEAPON_SWAP_DELAY;
}

/** Reading a note: the first time it is kept, and every time the words come up again. */
function readLog(state: SimState, id: string): void {
  const log = (state.arena.logs ?? []).find((entry) => entry.id === id);
  if (!log) return;
  const first = !state.logs.includes(id);
  if (first) state.logs = [...state.logs, id];
  state.events.push({ type: "log", id: log.id, title: log.title, text: log.text, first });
}

/** The notes and tapes picked up so far, in the order they were found, with their full text. */
export function collectedLogs(state: SimState): LoreLog[] {
  const found: LoreLog[] = [];
  for (const id of state.logs) {
    const log = (state.arena.logs ?? []).find((entry) => entry.id === id);
    if (log) found.push(log);
  }
  return found;
}

function takeFuse(state: SimState, id: string, at: Vec): void {
  const egg = state.arena.egg;
  if (!egg || state.egg.fuses.includes(id)) return;
  state.egg.fuses = [...state.egg.fuses, id];
  state.events.push({ type: "fuse", pos: { x: at.x, y: at.y }, have: state.egg.fuses.length, of: egg.fuses.length });
}

/** The generator takes its fuses and the lockdown starts: the dead pour in extra for `LOCKDOWN.seconds`. */
function startLockdown(state: SimState): void {
  const egg = state.arena.egg;
  if (!egg || state.egg.stage !== "hunting" || state.egg.fuses.length < egg.fuses.length) return;
  state.egg = { ...state.egg, stage: "lockdown", left: LOCKDOWN.seconds, spawnIn: 0.5 };
  // The generator is the only thing that gives the machines power: it comes on as the lockdown starts.
  state.power = true;
  const at = egg.generator.pos;
  state.events.push({ type: "power", pos: { x: at.x, y: at.y } });
  state.events.push({ type: "lockdown", seconds: LOCKDOWN.seconds });
}

/**
 * While the lockdown lasts extra zombies come in on top of the round. Surviving it ends it: the surge kills
 * everything on the map and every gun the player carries comes out upgraded and full.
 */
function updateLockdown(state: SimState, dt: number): void {
  const egg = state.egg;
  if (egg.stage === "boss") {
    updateBossRise(state, dt);
    return;
  }
  if (egg.stage !== "lockdown") return;
  egg.left = Math.max(0, egg.left - dt);
  if (egg.left <= 0) {
    finishLockdown(state);
    return;
  }
  egg.spawnIn -= dt;
  if (egg.spawnIn > 0 || crowdSize(state) >= crowdLimit(state.players.length) + LOCKDOWN.extraAlive) return;
  egg.spawnIn = LOCKDOWN.every / state.players.length;
  spawnZombie(state, LOCKDOWN.crowd[Math.floor(random(state) * LOCKDOWN.crowd.length)]);
}

function finishLockdown(state: SimState): void {
  const gen = state.arena.egg?.generator;
  // A map with a boss is not finished yet: the Foreman is next.
  state.egg.stage = state.arena.egg?.boss ? "boss" : "done";
  state.egg.spawnIn = BOSS.riseDelay;
  for (const player of state.players) {
    player.tiers = player.tiers.map(() => 1);
    refillGuns(player);
  }
  const at = gen?.pos ?? state.players[0].pos;
  state.events.push({ type: "eggdone", pos: { x: at.x, y: at.y } });
  nuke(state, at);
  awardTeam(state, LOCKDOWN.reward.points);
}

/** A fuse is out of reach while the guardian sitting on it is alive. */
export function fuseGuarded(state: SimState, fuseId: string): boolean {
  const place = state.arena.egg?.guardians?.find((guardian) => guardian.fuse === fuseId);
  return place !== undefined && state.enemies.some((enemy) => enemy.guard === place.id && enemy.health > 0);
}

/** A guardian still asleep on its fuse. It is not in play: no zombie to count, hear, sense or aim at. */
export function isSleepingGuardian(enemy: EnemyState): boolean {
  return enemy.guard !== undefined && isDormant(enemy);
}

/** How many zombies are in play. */
function crowdSize(state: SimState): number {
  return state.enemies.reduce((count, enemy) => (isSleepingGuardian(enemy) ? count : count + 1), 0);
}

/** A guardian is up and fighting: the rounds wait for it. */
export function guardianAwake(state: SimState): boolean {
  return state.enemies.some((enemy) => enemy.guard !== undefined && enemy.health > 0 && enemy.act !== undefined && enemy.act.mode !== "dormant");
}

/** The Foreman shut in its yard: it is not a zombie of the round, and nothing can hurt it until it wakes. */
export function isDormant(enemy: EnemyState): boolean {
  return enemy.act?.mode === "dormant";
}

/** The Foreman is up and fighting. A guardian does not count: see `guardianAwake`. */
export function bossAwake(state: SimState): boolean {
  return state.egg.stage === "boss" && state.enemies.some((enemy) => enemy.guard === undefined && enemy.act !== undefined && enemy.act.mode !== "dormant");
}

/** The beat between the lockdown and the boss, then the boss comes up where the map says. */
function updateBossRise(state: SimState, dt: number): void {
  const egg = state.egg;
  const place = state.arena.egg?.boss;
  if (!place || egg.bossRisen) return;
  egg.spawnIn -= dt;
  if (egg.spawnIn > 0) return;
  egg.bossRisen = true;
  const def = enemyDef(place.enemy);
  spawnEnemy(state, def.id, place.spawn, 0);
  state.events.push({ type: "bossrise", pos: { x: place.spawn.x, y: place.spawn.y }, title: def.boss?.title ?? def.name });
}

/**
 * Taking the bus: it drives to the Town Square and the run goes on there. The round count and each player's points, guns and perks
 * come along. The farm and everything on it stays behind, and the next round starts after the usual break.
 */
function leaveValley(state: SimState): void {
  if (state.egg.stage !== "done") return;
  const arena = TOWN_ARENA;
  state.arena = arena;
  state.walls = wallsWithDoors(arena, []);
  state.power = true;
  state.secret = false;
  state.box = null;
  state.doorsOpen = [];
  state.barricades = [];
  state.egg = { fuses: [], stage: "hunting", left: 0, spawnIn: 0, bossRisen: false };
  state.enemies = [];
  state.projectiles = [];
  state.grenades = [];
  state.spits = [];
  state.puddles = [];
  state.pickups = [];
  state.barrels = [];
  state.instaLeft = 0;
  state.doubleLeft = 0;
  // Everyone steps off the bus together, a little apart as at the start of a run.
  for (const player of state.players) {
    const pos = { x: arena.playerSpawn.x + SPAWN_OFFSETS[player.id].x, y: arena.playerSpawn.y + SPAWN_OFFSETS[player.id].y };
    resolveCircleAgainstWalls(pos, player.radius, state.walls);
    player.pos = pos;
  }
  state.wave.queue = [];
  state.wave.spawnIn = 0;
  state.wave.breakLeft = HORDE.breakSeconds;
  state.events.push({ type: "town" });
}

/** How many guns the player can carry: Mule Kick adds one. */
export function gunSlots(player: PlayerState): number {
  return SHOP.maxGuns + player.perks.reduce((sum, id) => sum + (PERKS[id].extraGuns ?? 0), 0);
}

/** A perk is the player's for the run. Health Boost raises max health and fills it; the others change every gun through `resolveWeapon`. */
function buyPerk(state: SimState, player: PlayerState, machineId: string, at: Vec): void {
  const machine = (state.arena.perks ?? []).find((entry) => entry.id === machineId);
  if (!machine || player.perks.includes(machine.perk)) return;
  const perk = PERKS[machine.perk];
  player.perks = [...player.perks, machine.perk];
  if (perk.maxHealthMult) {
    player.maxHealth *= perk.maxHealthMult;
    player.health = player.maxHealth;
  }
  state.events.push({ type: "perk", player: player.id, pos: { x: at.x, y: at.y }, perk: machine.perk, name: perk.name });
}

/** The machine upgrades the gun in hand and hands it back full: the bigger magazine and reserve are filled at once. */
function packHeldGun(state: SimState, player: PlayerState, at: Vec): void {
  const slot = player.weaponIndex;
  player.tiers[slot] = 1;
  state.stats.packed = true;
  const held = heldWeapon(player, slot);
  player.ammo[slot] = held.magazineSize;
  player.reserve[slot] = held.reserve;
  player.reloadLeft = 0;
  player.cooldown = WEAPON_SWAP_DELAY;
  state.events.push({ type: "pack", player: player.id, pos: { x: at.x, y: at.y }, name: held.name });
}

function openDoor(state: SimState, doorId: string): void {
  if (state.doorsOpen.includes(doorId)) return;
  state.doorsOpen = [...state.doorsOpen, doorId];
  state.walls = wallsWithDoors(state.arena, state.doorsOpen);
  // The map of the building changed, so the shared "which way" map is out of date.
  flowCaches.delete(state);
}

/** Every window gets all its boards back. */
function repairEverything(state: SimState): void {
  for (const barricade of state.barricades) {
    barricade.boards = BARRICADE.boards;
    barricade.fix = 0;
  }
}

/** Every gun a player carries comes full. */
function refillGuns(player: PlayerState): void {
  player.weaponIds.forEach((_id, index) => {
    const weapon = heldWeapon(player, index);
    player.ammo[index] = weapon.magazineSize;
    player.reserve[index] = weapon.reserve;
  });
  player.reloadLeft = 0;
}

/** Max Ammo fills everyone's guns. */
function refillAmmo(state: SimState): void {
  for (const player of state.players) refillGuns(player);
}

/* ------------------------------------------------------------------ waves */

function updateWaves(state: SimState, dt: number): void {
  // The rounds wait while a guardian is awake, for the beat before the Foreman shows, and while he is awake: a boss is the only thing on the map
  // that matters. While he sleeps in his yard they go on as usual, so the walk to his gate is a fight too.
  if (guardianAwake(state) || (state.egg.stage === "boss" && (!state.egg.bossRisen || bossAwake(state)))) return;
  const wave = state.wave;
  if (wave.breakLeft > 0) {
    wave.breakLeft -= dt;
    if (wave.breakLeft <= 0) startWave(state);
    return;
  }
  if (wave.queue.length > 0) {
    wave.spawnIn -= dt;
    if (wave.spawnIn <= 0 && crowdSize(state) < crowdLimit(state.players.length)) {
      spawnZombie(state, wave.queue.shift());
      wave.spawnIn = spawnInterval(wave.number, state.players.length);
    }
    return;
  }
  if (state.enemies.every(isDormant)) {
    const stats = state.stats;
    let flawless: number | undefined;
    if (state.damageTaken === stats.damageAtRoundStart) {
      stats.flawlessStreak += 1;
      stats.bestFlawless = Math.max(stats.bestFlawless, stats.flawlessStreak);
      flawless = awardTeam(state, POINTS.flawless + POINTS.flawlessStep * Math.min(POINTS.flawlessCap, stats.flawlessStreak - 1));
    } else {
      stats.flawlessStreak = 0;
    }
    state.events.push({ type: "waveclear", number: wave.number, flawless });
    wave.breakLeft = HORDE.breakSeconds;
  }
}

/** Round 45 in the Town Square: the Mayor. Beating him does not end the run. */
function isFinale(state: SimState): boolean {
  return state.wave.number === FINALE.round && (state.arena.chapter ?? 1) > 1;
}

function startWave(state: SimState): void {
  const wave = state.wave;
  wave.number += 1;
  for (const player of state.players) if (player.out) respawnPlayer(state, player);
  // The town's last round is the Mayor alone, and what he calls up.
  wave.queue = isFinale(state) ? [FINALE.boss] : waveQueue(wave.number, () => random(state), state.players.length);
  wave.spawnIn = 0.4;
  state.dropsThisWave = 0;
  state.stats.damageAtRoundStart = state.damageTaken;
  restockBarrels(state);
  state.events.push({ type: "wave", number: wave.number, finale: isFinale(state) || undefined });
}

/** Where the next zombie comes in: the yard outside a window that is open, or in a map without windows the spawn farthest from sight. */
function pickSpawn(state: SimState): Vec {
  const windows = activeBarricades(state);
  if (windows.length > 0) return windows[Math.floor(random(state) * windows.length)].spawn;
  const { spawns } = state.arena;
  const walls = state.walls;
  // Far from every player still up, and out of sight of all of them when it can be.
  const watchers = livePlayers(state).map((player) => player.pos);
  const nearest = (spawn: Vec): number => Math.min(...watchers.map((watcher) => distance(spawn, watcher)));
  const far = spawns.filter((spawn) => nearest(spawn) >= 360);
  const hidden = far.filter((spawn) => !watchers.some((watcher) => lineOfSight(spawn, watcher, walls)));
  const pool = hidden.length > 0 ? hidden : far;
  if (pool.length > 0) return pool[Math.floor(random(state) * pool.length)];
  return spawns.reduce((best, spawn) => (nearest(spawn) > nearest(best) ? spawn : best), spawns[0]);
}

function spawnZombie(state: SimState, defId: string | undefined): void {
  if (!defId) return;
  spawnEnemy(state, defId, pickSpawn(state), 34);
}

/** Puts a zombie within `spread` of `at`. A boss has its own health; everyone else has the round's. */
function spawnEnemy(state: SimState, defId: string, at: Vec, spread: number): void {
  const def = enemyDef(defId);
  const angle = random(state) * Math.PI * 2;
  const away = random(state) * spread;
  const pos = { x: at.x + Math.cos(angle) * away, y: at.y + Math.sin(angle) * away };
  resolveCircleAgainstWalls(pos, def.radius, state.walls);
  // A boss has as much health again for every player: the party shoots it together.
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
    // It sleeps in its yard until the gate is opened, and then lets the player see it before it does anything: the first roar and charge are a few seconds out.
    act: boss ? { mode: "dormant", left: 0, nextRoar: boss.roarEvery * 0.6, nextCharge: boss.chargeEvery * 0.7, heading: 0, struck: false, phase: 0 } : undefined,
  });
}

/* ---------------------------------------------------------------- zombies */

interface FlowCache {
  field: FlowField | null;
  /** The wall list it was built for: a door opening makes a new one. */
  walls: Wall[] | null;
  /** The cells the players were standing in when it was built. */
  cells: string;
  age: number;
}

const flowCaches = new WeakMap<SimState, FlowCache>();

/** The shared map to the players, rebuilt only when it has gone stale. It leads to whichever player a zombie could reach soonest. */
function flowFor(state: SimState, dt: number): FlowField {
  const grid = navGridFor(state.arena, state.walls);
  let cache = flowCaches.get(state);
  if (!cache) {
    cache = { field: null, walls: null, cells: "", age: 0 };
    flowCaches.set(state, cache);
  }
  cache.age += dt;
  const goals = livePlayers(state).map((player) => player.pos);
  const cells = goals.map((goal) => cellOf(grid, goal)).join(",");
  if (!cache.field || cache.walls !== state.walls || cells !== cache.cells || cache.age > FLOW_REFRESH) {
    cache.walls = state.walls;
    cache.field = buildFlow(grid, goals, cache.field ?? undefined);
    cache.cells = cells;
    cache.age = 0;
  }
  return cache.field;
}

/** The window this zombie is up against from outside and still boarded, if any. */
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

function updateEnemies(state: SimState, dt: number): void {
  if (state.enemies.length === 0) return;
  // The path map is only built once something awake needs it.
  let field: FlowField | undefined;
  const solids = enemySolids(state);

  for (const enemy of state.enemies) {
    const def = enemyDef(enemy.defId);
    // Each zombie goes for whoever is nearest it among those still standing.
    const player = nearestPlayer(state, enemy.pos);
    if (!player) return;
    enemy.hurt = Math.max(0, enemy.hurt - dt);
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);
    if ((enemy.haste ?? 0) > 0) enemy.haste = Math.max(0, (enemy.haste ?? 0) - dt);
    if ((enemy.frozen ?? 0) > 0) {
      // Frozen solid: no walking, no biting, no tearing boards.
      enemy.strike = 0;
      enemy.spitWind = 0;
      interrupt(enemy);
      enemy.frozen = Math.max(0, (enemy.frozen ?? 0) - dt);
      continue;
    }
    if (enemy.stagger > 0) {
      // Reeling from a heavy hit: no walking, no biting, no tearing boards. A bite it was winding up is lost.
      enemy.strike = 0;
      enemy.spitWind = 0;
      interrupt(enemy);
      enemy.stagger = Math.max(0, enemy.stagger - dt);
      continue;
    }
    if (def.boss && updateBoss(state, enemy, player, def, def.boss, solids, dt)) {
      // A slam, a charge or a roar that has started takes the place of a bite it was winding up.
      enemy.strike = 0;
      if (state.status !== "playing") return;
      continue;
    }
    if (enemy.strike > 0) {
      // Rearing back to bite: planted, turned to the player, until the bite comes down.
      const toward = Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x);
      const swing = Math.atan2(Math.sin(toward - enemy.facing), Math.cos(toward - enemy.facing));
      enemy.facing += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, swing));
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

    // Up against a boarded window from outside: stop and tear the boards off.
    const gate = dist > reach ? gateAt(state, enemy, def.radius) : null;
    enemy.breaching = gate?.id;
    if (gate) {
      const centre = rectCentre(gate.rect);
      const toGate = Math.atan2(centre.y - enemy.pos.y, centre.x - enemy.pos.x);
      const swing = Math.atan2(Math.sin(toGate - enemy.facing), Math.cos(toGate - enemy.facing));
      enemy.facing += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, swing));
      if (enemy.cooldown <= 0) tearBoard(state, gate, enemy);
      continue;
    }

    // Straight at the player when it can, otherwise along the shared map.
    let heading = Math.atan2(dy, dx);
    if (dist > DIRECT_RANGE || !segmentClear(enemy.pos, player.pos, def.radius, solids)) {
      field ??= flowFor(state, dt);
      const way = flowDirection(field, enemy.pos);
      if (way) heading = Math.atan2(way.y, way.x);
    }
    if (dist > reach + LEAN_RANGE) heading += (((enemy.id * 37) % 7) - 3) * (LEAN / 3);
    const turn = Math.atan2(Math.sin(heading - enemy.facing), Math.cos(heading - enemy.facing));
    enemy.facing += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, turn));

    if (dist > reach) {
      const rage = def.boss && enemy.act ? def.boss.rage.speed ** enemy.act.phase : 1;
      const speed = def.moveSpeed * rage * (enemy.pace ?? 1) * ((enemy.haste ?? 0) > 0 ? HASTE.mult : 1);
      enemy.pos.x += Math.cos(enemy.facing) * speed * dt;
      enemy.pos.y += Math.sin(enemy.facing) * speed * dt;
    } else if (enemy.cooldown <= 0) {
      // In reach: rear back. The next bite is counted from here, so a player who stands still is bitten as often as ever.
      enemy.strike = biteWindup(def);
      enemy.cooldown = 1 / def.fireRate;
      state.events.push({ type: "bitewind", id: enemy.id, defId: enemy.defId, pos: { x: enemy.pos.x, y: enemy.pos.y }, angle: Math.atan2(dy, dx), seconds: enemy.strike });
    }
  }
  separateEnemies(state, solids);
  freeStuckZombies(state, dt);
}

/**
 * A spitter that has a clear shot at the player within its range rears back, then lets a glob go at where the
 * player stands at that moment. Between spits it holds its ground once it is close enough. True when it used
 * the step (so it does not also walk or bite).
 */
function updateSpitter(state: SimState, enemy: EnemyState, player: PlayerState, def: EnemyDefinition, spit: SpitTraits, dt: number, solids: Wall[]): boolean {
  enemy.spitCooldown = Math.max(0, (enemy.spitCooldown ?? 0) - dt);
  const dx = player.pos.x - enemy.pos.x;
  const dy = player.pos.y - enemy.pos.y;
  const dist = Math.hypot(dx, dy);
  const toward = Math.atan2(dy, dx);
  const turnTo = (): void => {
    const swing = Math.atan2(Math.sin(toward - enemy.facing), Math.cos(toward - enemy.facing));
    enemy.facing += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, swing));
  };
  if ((enemy.spitWind ?? 0) > 0) {
    turnTo();
    enemy.spitWind = (enemy.spitWind ?? 0) - dt;
    if ((enemy.spitWind ?? 0) > 0) return true;
    enemy.spitWind = 0;
    const out = def.radius + spit.radius;
    state.spits.push({
      id: state.nextId,
      pos: { x: enemy.pos.x + Math.cos(toward) * out, y: enemy.pos.y + Math.sin(toward) * out },
      vel: { x: Math.cos(toward) * spit.speed, y: Math.sin(toward) * spit.speed },
      left: spit.range * 1.4,
      damage: spit.damage,
      radius: spit.radius,
    });
    state.nextId += 1;
    state.events.push({ type: "spit", id: enemy.id, pos: { x: enemy.pos.x, y: enemy.pos.y }, angle: toward });
    return true;
  }
  // Close enough to bite: it bites like any other.
  if (dist <= def.radius + player.radius + def.attackRange) return false;
  if (dist > spit.range || !segmentClear(enemy.pos, player.pos, spit.radius, solids)) return false;
  if (enemy.spitCooldown <= 0) {
    enemy.spitWind = spit.windup;
    enemy.spitCooldown = spit.every;
    turnTo();
    state.events.push({ type: "spitwind", id: enemy.id, pos: { x: enemy.pos.x, y: enemy.pos.y }, angle: toward, seconds: spit.windup });
    return true;
  }
  // Waiting for the next one: it plants its feet once it is near enough, and keeps coming until then.
  if (dist > spit.hold) return false;
  turnTo();
  return true;
}

/** A bite or a lunge hurts a little more every round, a boss's own blows do not scale. */
function blow(state: SimState, base: number): number {
  return Math.round(base * roundDamage(state.wave.number));
}

/** A lunge, stamp or scream knocked off: it loses the move and has to wait a moment before it tries again, or a heavy gun would only make it use the move more. */
function interrupt(enemy: EnemyState): void {
  if (!enemy.move) return;
  enemy.move = undefined;
  enemy.skillIn = Math.max(enemy.skillIn ?? 0, INTERRUPTED_WAIT);
}

function turnToward(enemy: EnemyState, toward: number, dt: number): void {
  const swing = Math.atan2(Math.sin(toward - enemy.facing), Math.cos(toward - enemy.facing));
  enemy.facing += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, swing));
}

/**
 * The leaper's lunge, the brute's stamp and the screamer's scream. Each rears back first, with a warning the
 * player can read, and each leaves the zombie open afterwards. True when it used the step.
 */
function updateSpecial(state: SimState, enemy: EnemyState, player: PlayerState, def: EnemyDefinition, dt: number, solids: Wall[]): boolean {
  const toward = Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x);
  const away = distance(enemy.pos, player.pos);
  if (def.leap) return updateLeap(state, enemy, player, def, def.leap, toward, away, dt, solids);
  if (def.stomp) return updateStomp(state, enemy, player, def.stomp, toward, away, dt);
  if (def.scream) return updateScream(state, enemy, player, def.scream, toward, away, dt, solids);
  return false;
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
    const wantX = enemy.pos.x + Math.cos(move.heading) * leap.speed * dt;
    const wantY = enemy.pos.y + Math.sin(move.heading) * leap.speed * dt;
    enemy.pos.x = wantX;
    enemy.pos.y = wantY;
    resolveCircleAgainstWalls(enemy.pos, def.radius, solids);
    const crashed = Math.hypot(enemy.pos.x - wantX, enemy.pos.y - wantY) > 0.5;
    if (!move.struck) {
      const struck = livePlayers(state).filter((target) => distance(enemy.pos, target.pos) <= def.radius + target.radius + BOSS.chargeReach);
      if (struck.length > 0) {
        move.struck = true;
        for (const target of struck) damagePlayer(state, target, blow(state, leap.damage), enemy.pos);
      }
    }
    move.left -= dt;
    if (crashed || move.left <= 0) {
      // Spent: it lies winded where it landed, the player's opening.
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
    state.events.push({ type: "leapwind", id: enemy.id, pos: { x: enemy.pos.x, y: enemy.pos.y }, heading: toward });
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
    for (const caught of livePlayers(state)) {
      if (distance(enemy.pos, caught.pos) <= stomp.radius + caught.radius && lineOfSight(enemy.pos, caught.pos, state.walls)) damagePlayer(state, caught, blow(state, stomp.damage), enemy.pos);
    }
    state.events.push({ type: "slam", pos: { x: enemy.pos.x, y: enemy.pos.y }, radius: stomp.radius });
    enemy.move = undefined;
    enemy.skillIn = stomp.every;
    enemy.stagger = stomp.winded;
    return true;
  }
  enemy.skillIn = Math.max(0, (enemy.skillIn ?? stomp.every * 0.5) - dt);
  if (enemy.skillIn <= 0 && away <= stomp.radius * 0.8 + player.radius) {
    enemy.move = { mode: "wind", left: stomp.windup, heading: toward, struck: false };
    state.events.push({ type: "slamwind", pos: { x: enemy.pos.x, y: enemy.pos.y }, radius: stomp.radius });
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
    // The ground gives up a few walkers round it, as many as the crowd limit has room for.
    const room = Math.max(0, crowdLimit(state.players.length) - crowdSize(state));
    const count = Math.min(scream.adds, room);
    for (let n = 0; n < count; n += 1) {
      const angle = (n / scream.adds) * Math.PI * 2 + enemy.facing;
      spawnEnemy(state, "walker", { x: enemy.pos.x + Math.cos(angle) * BOSS.addsRing, y: enemy.pos.y + Math.sin(angle) * BOSS.addsRing }, 0);
    }
    for (const other of state.enemies) {
      if (other !== enemy && other.health > 0 && !isDormant(other) && distance(other.pos, enemy.pos) <= scream.radius) other.haste = scream.hasteSeconds;
    }
    state.events.push({ type: "scream", pos: { x: enemy.pos.x, y: enemy.pos.y }, radius: scream.radius });
    return true;
  }
  enemy.skillIn = Math.max(0, (enemy.skillIn ?? scream.every * 0.3) - dt);
  const sees = away <= scream.range && segmentClear(enemy.pos, player.pos, 6, solids);
  if (sees && enemy.skillIn <= 0) {
    enemy.move = { mode: "wind", left: scream.windup, heading: toward, struck: false };
    state.events.push({ type: "roar", pos: { x: enemy.pos.x, y: enemy.pos.y } });
    return true;
  }
  // It keeps its distance once it is near enough and can see the player, so it never gets close enough to bite.
  // Round a wall it keeps coming, along the shared map.
  if (sees && away <= scream.hold) {
    turnToward(enemy, toward, dt);
    return true;
  }
  return false;
}

/** The pools dry up, and hurt anyone standing in one every half second. */
function updatePuddles(state: SimState, dt: number): void {
  if (state.puddles.length === 0) return;
  for (const puddle of state.puddles) {
    puddle.left -= dt;
    puddle.tick -= dt;
    if (puddle.tick > 0) continue;
    puddle.tick += PUDDLES.tick;
    for (const player of livePlayers(state)) {
      if (state.status === "playing" && distance(player.pos, puddle.pos) <= puddle.radius + player.radius) damagePlayer(state, player, puddle.damage * PUDDLES.tick, puddle.pos);
    }
  }
  state.puddles = state.puddles.filter((puddle) => puddle.left > 0);
}

/** A rotter's pool, where it fell. Past the limit the oldest dries up at once. */
function leavePuddle(state: SimState, at: Vec, ooze: OozeTraits): void {
  state.puddles.push({ id: state.nextId, pos: { x: at.x, y: at.y }, radius: ooze.radius, left: ooze.seconds, damage: ooze.damage, tick: PUDDLES.tick });
  state.nextId += 1;
  if (state.puddles.length > PUDDLES.max) state.puddles.shift();
  state.events.push({ type: "puddle", pos: { x: at.x, y: at.y }, radius: ooze.radius });
}

function updateSpits(state: SimState, dt: number): void {
  if (state.spits.length === 0) return;
  const alive: SpitState[] = [];
  for (const glob of state.spits) {
    const speed = Math.hypot(glob.vel.x, glob.vel.y);
    const length = Math.min(speed * dt, glob.left);
    const scale = speed > 0 ? length / speed : 0;
    const from = glob.pos;
    const to = { x: from.x + glob.vel.x * scale, y: from.y + glob.vel.y * scale };
    let wallT = Infinity;
    for (const wall of state.walls) {
      const t = segmentWallHit(from, to, wall);
      if (t !== null && t < wallT) wallT = t;
    }
    // The first player it meets along the way.
    let playerT = Infinity;
    let victim: PlayerState | null = null;
    if (state.status === "playing") {
      for (const player of state.players) {
        if (isDown(player)) continue;
        const t = segmentCircleHit(from, to, player.pos, player.radius + glob.radius);
        if (t !== null && t < playerT) {
          playerT = t;
          victim = player;
        }
      }
    }
    if (victim && playerT < wallT) {
      const at = { x: from.x + (to.x - from.x) * playerT, y: from.y + (to.y - from.y) * playerT };
      state.events.push({ type: "spitburst", pos: at, hit: true });
      damagePlayer(state, victim, glob.damage, at);
      continue;
    }
    if (wallT < Infinity) {
      state.events.push({ type: "spitburst", pos: { x: from.x + (to.x - from.x) * wallT, y: from.y + (to.y - from.y) * wallT }, hit: false });
      continue;
    }
    glob.pos = to;
    glob.left -= length;
    if (glob.left <= 0) {
      state.events.push({ type: "spitburst", pos: { x: to.x, y: to.y }, hit: false });
      continue;
    }
    alive.push(glob);
  }
  state.spits = alive;
}

/** Seconds a kind of zombie rears back before it bites. */
export function biteWindup(def: EnemyDefinition): number {
  return def.biteWindup ?? BITE.windup;
}

/** The bite comes down: it hurts if the player is still within reach (with a little give), and misses if they have stepped clear. */
function biteLands(state: SimState, enemy: EnemyState, def: EnemyDefinition): void {
  // It bites whoever is nearest when the bite comes down.
  const player = nearestPlayer(state, enemy.pos);
  if (!player) return;
  const hit = distance(enemy.pos, player.pos) <= def.radius + player.radius + def.attackRange + BITE.grace;
  const angle = Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x);
  state.events.push({ type: "bite", id: enemy.id, pos: { x: enemy.pos.x, y: enemy.pos.y }, angle, hit });
  if (hit) damagePlayer(state, player, def.boss ? def.damage : blow(state, def.damage), enemy.pos);
}

/** Puts a stuck guardian back on its fuse, asleep. It keeps the damage it has taken and the phase it has reached. */
function sleepGuardian(enemy: EnemyState, place: GuardianPlace): void {
  enemy.pos = { x: place.spawn.x, y: place.spawn.y };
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

/** How wide a slam reaches in the given phase: a fifth wider each time it is hurt past a threshold. */
function slamRadius(base: number, phase: number): number {
  return base * (1 + 0.2 * phase);
}

/**
 * The boss's routine on top of the ordinary chase and bite. Walking, it counts down to its next roar and its
 * next charge (a charge needs some room to run). Returns true on a tick where it did something of its own and
 * the ordinary chase should be skipped.
 */
function updateBoss(state: SimState, enemy: EnemyState, player: PlayerState, def: EnemyDefinition, traits: BossTraits, solids: Wall[], dt: number): boolean {
  const act = enemy.act;
  if (!act) return false;
  const toPlayer = Math.atan2(player.pos.y - enemy.pos.y, player.pos.x - enemy.pos.x);
  const away = distance(enemy.pos, player.pos);

  // Shut in: it waits, and nothing about the fight starts, until the gate to its yard is open.
  if (act.mode === "dormant") {
    // A guardian wakes when the player comes near its fuse. The Foreman wakes when the gate to his yard is paid for.
    const place = enemy.guard === undefined ? undefined : state.arena.egg?.guardians?.find((guardian) => guardian.id === enemy.guard);
    if (place) {
      if (act.rearm) {
        if (away > place.wake) act.rearm = false;
        return true;
      }
      // It wakes when you are near and it can see you, so a wall or a shut gate keeps it asleep. Not while you stand on it.
      if (away > place.wake || away < def.radius + player.radius || !roomOpen(state, place.room) || !lineOfSight(enemy.pos, player.pos, state.walls)) return true;
    } else {
      const room = state.arena.egg?.boss?.room;
      if (room !== undefined && !roomOpen(state, room)) return true;
    }
    act.mode = "walk";
    // A guardian woken on top of the player still gives them a moment before the first bite.
    if (enemy.guard !== undefined) enemy.cooldown = Math.max(enemy.cooldown, 1);
    // The banner and shake are for the first wake only.
    if (!act.woke) {
      act.woke = true;
      state.events.push({ type: "bosswake", pos: { x: enemy.pos.x, y: enemy.pos.y }, title: traits.title });
    }
    return true;
  }

  // Every threshold of health it falls through makes it angrier, and drops a Max Ammo for the fight ahead.
  const phase = traits.rage.at.filter((share) => enemy.health / enemy.maxHealth <= share).length;
  if (phase > act.phase) {
    act.phase = phase;
    act.nextRoar = 0;
    state.events.push({ type: "rage", pos: { x: enemy.pos.x, y: enemy.pos.y }, phase });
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
      // It only slams when someone is close enough to be caught; until then it keeps walking in.
      if (act.nextSlam <= 0 && away <= slamRadius(slam.radius, act.phase) + player.radius) {
        act.mode = "slam";
        act.left = slam.windup;
        // Fixed now, so the ring the player is stepping out of is the ring that hits, whatever the phase does meanwhile.
        act.slamRadius = slamRadius(slam.radius, act.phase);
        state.events.push({ type: "slamwind", pos: { x: enemy.pos.x, y: enemy.pos.y }, radius: act.slamRadius });
        return true;
      }
    }
    if (act.nextRoar <= 0) {
      act.mode = "roar";
      act.left = traits.roarSeconds;
      state.events.push({ type: "roar", pos: { x: enemy.pos.x, y: enemy.pos.y } });
      return true;
    }
    if (act.nextCharge <= 0 && away > BOSS.chargeMinRange) {
      act.mode = "windup";
      act.left = traits.windup;
      act.heading = toPlayer;
      act.struck = false;
      act.chain = (traits.chain ?? 1) - 1 + (traits.chain !== undefined && act.phase >= traits.rage.at.length ? 1 : 0);
      enemy.facing = toPlayer;
      state.events.push({ type: "charge", pos: { x: enemy.pos.x, y: enemy.pos.y }, heading: toPlayer });
      return true;
    }
    return false;
  }

  act.left -= dt;
  if (act.mode === "roar") {
    enemy.facing = toPlayer;
    if (act.left > 0) return true;
    // The ground gives up a few walkers in a ring round it, as many as the crowd limit has room for.
    const room = Math.max(0, crowdLimit(state.players.length) - crowdSize(state));
    const wanted = (traits.adds + traits.rage.adds * act.phase) * state.players.length;
    const count = Math.min(wanted, room);
    for (let n = 0; n < count; n += 1) {
      const angle = (n / wanted) * Math.PI * 2 + enemy.facing;
      // From the second phase on, every other one is a riot zombie.
      const [usual, late] = traits.addKinds ?? ["walker", "armored"];
      const kind = traits.callKinds ? traits.callKinds[(n + act.phase) % traits.callKinds.length] : act.phase >= 2 && n % 2 === 1 ? late : usual;
      spawnEnemy(state, kind, { x: enemy.pos.x + Math.cos(angle) * BOSS.addsRing, y: enemy.pos.y + Math.sin(angle) * BOSS.addsRing }, 0);
    }
    act.mode = "walk";
    act.nextRoar = traits.roarEvery * calmer;
    return true;
  }
  if (act.mode === "slam" && traits.slam) {
    const radius = act.slamRadius ?? slamRadius(traits.slam.radius, act.phase);
    if (act.echoIn !== undefined && traits.quake) {
      // The second ring: it hits what stands outside the first, now that the first has passed.
      act.echoIn -= dt;
      if (act.echoIn > 0) return true;
      const outer = act.echoOuter ?? traits.quake.outer;
      for (const caught of livePlayers(state)) {
        const gap = distance(enemy.pos, caught.pos);
        if (gap > radius + caught.radius && gap <= outer + caught.radius && lineOfSight(enemy.pos, caught.pos, state.walls)) damagePlayer(state, caught, traits.quake.damage, enemy.pos);
      }
      state.events.push({ type: "slam", pos: { x: enemy.pos.x, y: enemy.pos.y }, radius: outer });
      act.echoIn = undefined;
      act.echoOuter = undefined;
      act.mode = "walk";
      act.nextSlam = traits.slam.every * calmer;
      enemy.stagger = traits.slam.winded;
      return true;
    }
    if (act.left > 0) return true;
    // The ring catches everyone standing in it.
    for (const caught of livePlayers(state)) {
      if (distance(enemy.pos, caught.pos) <= radius + caught.radius && lineOfSight(enemy.pos, caught.pos, state.walls)) damagePlayer(state, caught, traits.slam.damage, enemy.pos);
    }
    state.events.push({ type: "slam", pos: { x: enemy.pos.x, y: enemy.pos.y }, radius });
    if (traits.quake) {
      act.echoIn = traits.quake.echo;
      act.echoOuter = traits.quake.outer * (1 + 0.2 * act.phase);
      return true;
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

  // Charging: a straight run along the heading it picked, at whatever is in the way.
  const speed = traits.chargeSpeed;
  const wantX = enemy.pos.x + Math.cos(act.heading) * speed * dt;
  const wantY = enemy.pos.y + Math.sin(act.heading) * speed * dt;
  enemy.pos.x = wantX;
  enemy.pos.y = wantY;
  resolveCircleAgainstWalls(enemy.pos, def.radius, solids);
  const crashed = Math.hypot(enemy.pos.x - wantX, enemy.pos.y - wantY) > 0.5;
  if (!act.struck) {
    const struck = livePlayers(state).filter((target) => distance(enemy.pos, target.pos) <= def.radius + target.radius + BOSS.chargeReach);
    if (struck.length > 0) {
      act.struck = true;
      for (const target of struck) damagePlayer(state, target, traits.chargeDamage, enemy.pos);
    }
  }
  if (!crashed && act.left <= 0 && (act.chain ?? 0) > 0) {
    // Another lunge straight away, re-aimed at wherever the player has got to.
    act.chain = (act.chain ?? 0) - 1;
    act.mode = "windup";
    act.left = traits.windup;
    act.heading = toPlayer;
    act.struck = false;
    enemy.facing = toPlayer;
    state.events.push({ type: "charge", pos: { x: enemy.pos.x, y: enemy.pos.y }, heading: toPlayer });
    return true;
  }
  if (crashed || act.left <= 0) {
    if (act.pounce && traits.pounce) {
      // A pounce comes down in a ring wherever it ended.
      const radius = slamRadius(traits.pounce.radius, act.phase);
      for (const caught of livePlayers(state)) {
        if (distance(enemy.pos, caught.pos) <= radius + caught.radius && lineOfSight(enemy.pos, caught.pos, state.walls)) damagePlayer(state, caught, traits.pounce.damage, enemy.pos);
      }
      state.events.push({ type: "slam", pos: { x: enemy.pos.x, y: enemy.pos.y }, radius });
      act.pounce = false;
    }
    // Winded at the end of a run, a crash or a miss alike: the player's opening.
    act.mode = "walk";
    act.nextCharge = traits.chargeEvery * calmer;
    enemy.stagger = traits.winded;
  }
  return true;
}

/**
 * A scripted boss walks at the player, biting what it reaches, until its beat runs out. Then it does the next move in its
 * routine. The beat only runs down while it walks, so every move is followed by a stretch of plain chase.
 */
function runScript(state: SimState, enemy: EnemyState, def: EnemyDefinition, traits: BossTraits, script: NonNullable<BossTraits["script"]>, toPlayer: number, away: number, calmer: number, dt: number): boolean {
  const act = enemy.act;
  if (!act) return false;
  act.beat = (act.beat ?? script.gap) - dt;
  if (act.beat > 0) return false;
  const step = act.step ?? 0;
  act.step = step + 1;
  act.beat = script.gap * calmer;
  let move = script.moves[step % script.moves.length];
  // A pounce lands where the player stands, so from right on top of them it would be a bite: a quake instead.
  if (move === "pounce" && (!traits.pounce || away < def.radius + 50)) move = "quake";
  enemy.facing = toPlayer;
  if (move === "pounce") {
    act.mode = "windup";
    act.left = traits.windup;
    act.heading = toPlayer;
    act.struck = false;
    act.chain = 0;
    act.pounce = true;
    // It comes down where the player is now, not past them.
    act.landIn = Math.max(0.25, Math.min(traits.chargeSeconds, away / traits.chargeSpeed));
    state.events.push({ type: "charge", pos: { x: enemy.pos.x, y: enemy.pos.y }, heading: toPlayer });
  } else if (move === "quake" && traits.slam) {
    act.mode = "slam";
    act.left = traits.slam.windup;
    act.slamRadius = slamRadius(traits.slam.radius, act.phase);
    act.echoIn = undefined;
    state.events.push({ type: "slamwind", pos: { x: enemy.pos.x, y: enemy.pos.y }, radius: traits.quake ? traits.quake.outer * (1 + 0.2 * act.phase) : act.slamRadius });
  } else {
    act.mode = "roar";
    act.left = traits.roarSeconds;
    state.events.push({ type: "roar", pos: { x: enemy.pos.x, y: enemy.pos.y } });
  }
  return true;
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
 * Last resort for a zombie wedged somewhere the steering cannot fix (it can circle in place at full speed, so
 * speed tells nothing): one that has not got out of a small circle for a few seconds while still far from the
 * player is picked up and put at a spawn, as zombie games do. Without it a single stuck zombie would hold a
 * whole round open for good. Zombies queueing in the yard for a boarded window are waiting, not stuck.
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
      enemy.anchor = { x: enemy.pos.x, y: enemy.pos.y };
      enemy.stuck = 0;
      continue;
    }
    enemy.stuck = (enemy.stuck ?? 0) + dt;
    if (enemy.stuck < STUCK_SECONDS) continue;
    const place = def.boss && enemy.guard !== undefined ? state.arena.egg?.guardians?.find((guardian) => guardian.id === enemy.guard) : undefined;
    if (place) {
      sleepGuardian(enemy, place);
      enemy.stuck = 0;
      continue;
    }
    const at = pickSpawn(state);
    enemy.pos = { x: at.x, y: at.y };
    resolveCircleAgainstWalls(enemy.pos, def.radius, state.walls);
    enemy.anchor = { x: enemy.pos.x, y: enemy.pos.y };
    enemy.stuck = 0;
  }
}

/** Zombies shoulder each other apart, and none walks through the player. */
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
      if (dist < min && dist > 1e-6) {
        // A sleeper is left where it is, and the player is not shoved either: it cannot bite and shots pass through it.
        if (!isDormant(a)) {
          a.pos.x = player.pos.x + (dx / dist) * min;
          a.pos.y = player.pos.y + (dy / dist) * min;
        }
      }
    }
  }
  for (const enemy of enemies) resolveCircleAgainstWalls(enemy.pos, enemyDef(enemy.defId).radius, solids);
}

interface HitKind {
  how: KillHow;
  /** Pixels the hit shoves the zombie, for a zombie of `KNOCKBACK_RADIUS`. */
  knockback: number;
  /** Seconds the hit leaves it reeling. */
  stagger: number;
}

const PLAIN_HIT: HitKind = { how: "body", knockback: 0, stagger: 0 };

/** How much of a bullet gets through: a shield only counts for shots that meet it head on. */
function armorAgainst(def: EnemyDefinition, enemy: EnemyState, dir: Vec): number {
  if (!def.shield) return def.armor;
  const fromShooter = Math.atan2(-dir.y, -dir.x);
  const off = Math.abs(Math.atan2(Math.sin(fromShooter - enemy.facing), Math.cos(fromShooter - enemy.facing)));
  return off <= def.shield.arc ? def.armor : 1;
}

/** `by` is the player credited with the hit and paid for the kill; fire with no owner and the like pay nobody. */
function damageEnemy(state: SimState, enemy: EnemyState, amount: number, at: Vec, push: Vec | null, by: PlayerState | null, kind: HitKind = PLAIN_HIT): void {
  if (isDormant(enemy)) return;
  const def = enemyDef(enemy.defId);
  // Insta-Kill: whatever lands, kills. Not the boss: it takes the hit like any other.
  enemy.health -= state.instaLeft > 0 && !def.boss ? Math.max(amount, enemy.health) : amount;
  enemy.hurt = ENEMY_HURT_FLASH;
  const angle = push ? Math.atan2(push.y, push.x) : undefined;
  state.events.push({ type: "hit", pos: { x: at.x, y: at.y }, target: "enemy", id: enemy.id, precision: kind.how !== "body", angle });
  if (enemy.health > 0 && !def.boss) {
    enemy.stagger = Math.max(enemy.stagger, kind.stagger);
    if (push) {
      // Heavier zombies get shoved less.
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
  state.events.push({ type: "kill", by: by?.id ?? null, id: enemy.id, pos: { x: enemy.pos.x, y: enemy.pos.y }, defId: enemy.defId, points, how, angle });
  if (def.boss) bossDown(state, enemy, def.boss);
  if (def.ooze) leavePuddle(state, enemy.pos, def.ooze);
  if (!paid) return;
  if (def.burst) burstZombie(state, enemy, def.burst, by);

  // The last zombie of a hound round always leaves Max Ammo.
  const lastOfRound = state.wave.queue.length === 0 && !state.enemies.some((other) => other !== enemy && other.guard === undefined && other.health > 0 && !isDormant(other));
  // A boss leaves its own Max Ammo (see bossDown) and takes no part in the drop rolls.
  if (def.boss) return;
  if (isHoundRound(state.wave.number) && !isFinale(state) && lastOfRound) dropPickup(state, enemy.pos, "maxammo");
  else if (state.dropsThisWave < PICKUPS.maxPerWave && random(state) < def.dropChance) dropPickup(state, enemy.pos);
}

/** A boss is dead. The Foreman finishes the story and the bus can take the player out. */
function bossDown(state: SimState, enemy: EnemyState, traits: BossTraits): void {
  // A guardian leaves its fuse and a Max Ammo. Only the Foreman ends the story.
  const last = enemy.guard === undefined && !traits.keepsGoing;
  if (last) state.egg.stage = "done";
  state.events.push({ type: "bossdown", pos: { x: enemy.pos.x, y: enemy.pos.y }, title: traits.title, last, goesOn: traits.keepsGoing || undefined });
  if (BOSS.dropsMaxAmmo) dropPickup(state, enemy.pos, "maxammo");
}

/** A bloater bursts: nearby zombies take the blast (and may burst too), and so does the player if they were too close. */
function burstZombie(state: SimState, source: EnemyState, burst: { radius: number; damage: number }, by: PlayerState | null): void {
  state.events.push({ type: "burst", pos: { x: source.pos.x, y: source.pos.y }, radius: burst.radius });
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

function dropPickup(state: SimState, at: Vec, forced?: PickupKind): void {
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
  state.pickups.push({ id: state.nextId++, kind, pos: { x: at.x, y: at.y }, left: PICKUPS.life });
}

/* ------------------------------------------------------------- projectiles */

function updateProjectiles(state: SimState, dt: number): void {
  const survivors: SimState["projectiles"] = [];

  for (const shot of state.projectiles) {
    const speed = Math.hypot(shot.vel.x, shot.vel.y);
    const stepLength = Math.min(speed * dt, shot.maxRange - shot.travelled);
    const scale = speed > 0 ? stepLength / speed : 0;
    const from = shot.from ?? shot.pos;
    const to = { x: shot.pos.x + shot.vel.x * scale, y: shot.pos.y + shot.vel.y * scale };
    shot.from = undefined;

    // The nearest thing along this step wins, so a wall shields what is behind it.
    let wallT = Infinity;
    for (const wall of state.walls) {
      const t = segmentWallHit(from, to, wall);
      if (t !== null && t < wallT) wallT = t;
    }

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
      // How far the line of the shot runs from the middle of the zombie.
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
      // A hit that does not kill pays a little; the kill itself paid already.
      if (hit.health > 0) {
        awardPoints(state, by, POINTS.hit);
        // Cold and fire stay on the zombie. The Foreman does not freeze.
        if (shot.freeze && !def.boss) hit.frozen = shot.freeze;
        if (shot.burn) {
          hit.burning = shot.burn;
          hit.burnBy = by.id;
        }
      }
      // A shot that passes through goes on, unless a wall ends it before it is out of this step.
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

/* ----------------------------------------------------------------- barrels */

const playerSolidCache = new WeakMap<SimState, { walls: Wall[]; barrels: SimState["barrels"]; count: number; out: Wall[] }>();

/**
 * What the player cannot walk through: the walls (and any shut door), every window whether boarded or not, and
 * a round wall for every barrel standing. Zombies do not collide with barrels: they steer by a map that knows
 * nothing of barrels and would wedge against one, stalling a round.
 */
function playerSolids(state: SimState): Wall[] {
  const cached = playerSolidCache.get(state);
  if (cached && cached.walls === state.walls && cached.barrels === state.barrels && cached.count === state.barrels.length) return cached.out;
  const out: Wall[] = [
    ...state.walls,
    ...(state.arena.barricades ?? []).map((barricade) => barricade.rect),
    ...state.barrels.map((barrel) => ({ x: barrel.pos.x, y: barrel.pos.y, r: BARRELS.radius })),
  ];
  playerSolidCache.set(state, { walls: state.walls, barrels: state.barrels, count: state.barrels.length, out });
  return out;
}

const enemySolidCache = new WeakMap<SimState, { walls: Wall[]; key: string; out: Wall[] }>();

/** What zombies cannot walk through: the walls, and every window that still has a board on it. */
function enemySolids(state: SimState): Wall[] {
  const key = state.barricades.map((barricade) => (barricade.boards > 0 ? "1" : "0")).join("");
  const cached = enemySolidCache.get(state);
  if (cached && cached.walls === state.walls && cached.key === key) return cached.out;
  const out: Wall[] = [...state.walls, ...(state.arena.barricades ?? []).filter((barricade) => boardsAt(state, barricade.id) > 0).map((barricade) => barricade.rect)];
  enemySolidCache.set(state, { walls: state.walls, key, out });
  return out;
}

/** Puts back every barrel that was blown up since the last round. */
function restockBarrels(state: SimState): void {
  const spots = state.arena.barrels ?? [];
  const standing = new Set(state.barrels.map((barrel) => barrel.home));
  const fresh = spots
    .map((pos, home) => ({ pos, home }))
    .filter(({ pos, home }) => !standing.has(home) && state.players.every((player) => distance(pos, player.pos) > 60) && !state.enemies.some((enemy) => distance(enemy.pos, pos) < 40));
  if (fresh.length === 0) return;
  state.barrels = [
    ...state.barrels,
    ...fresh.map(({ pos, home }) => ({ id: state.nextId++, home, pos: { ...pos }, health: BARRELS.health })),
  ];
}

/** A barrel goes up: zombies and the player in the blast are hurt, and any barrel in reach goes up with it. */
function popBarrel(state: SimState, barrel: BarrelState, by: PlayerState | null): void {
  state.barrels = state.barrels.filter((other) => other !== barrel);
  state.events.push({ type: "barrel", pos: { x: barrel.pos.x, y: barrel.pos.y } });
  blastAt(state, barrel.pos, BARRELS, by, "everyone");
}

/** What a blast does: zombies near it lose up to `zombieDamage` (half at the edge), the player up to `playerDamage`, and a barrel in reach goes off too. */
function blastAt(state: SimState, at: Vec, blast: { blastRadius: number; zombieDamage: number; playerDamage: number; playerFloor: number }, by: PlayerState | null, hurts: "everyone" | "thrower"): void {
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

/* ---------------------------------------------------------------- grenades */

function throwGrenade(state: SimState, player: PlayerState): void {
  player.grenades -= 1;
  player.grenadeCooldown = GRENADES.cooldown;
  const heading = { x: Math.cos(player.aim), y: Math.sin(player.aim) };
  const out = player.radius + GRENADES.radius + 2;
  const pos = { x: player.pos.x + heading.x * out, y: player.pos.y + heading.y * out };
  // Thrown from against a wall it starts inside it: stand it back in the open.
  resolveCircleAgainstWalls(pos, GRENADES.radius, state.walls);
  state.grenades.push({ id: state.nextId, owner: player.id, pos, vel: { x: heading.x * GRENADES.throwSpeed, y: heading.y * GRENADES.throwSpeed }, fuse: GRENADES.fuse, spin: 0 });
  state.nextId += 1;
  state.events.push({ type: "throw", player: player.id, pos: { x: pos.x, y: pos.y }, aim: player.aim });
}

function updateGrenades(state: SimState, dt: number): void {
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
    // A wall pushed it back along one axis or both: that part of its travel turns round.
    if (Math.abs(grenade.pos.x - wantX) > 0.01) grenade.vel.x *= -GRENADES.bounce;
    if (Math.abs(grenade.pos.y - wantY) > 0.01) grenade.vel.y *= -GRENADES.bounce;
    grenade.spin += Math.hypot(grenade.vel.x, grenade.vel.y) * dt * 0.05;
    if (grenade.fuse <= 0) gone.push(grenade);
  }
  for (const grenade of gone) {
    state.grenades = state.grenades.filter((other) => other !== grenade);
    state.events.push({ type: "blast", pos: { x: grenade.pos.x, y: grenade.pos.y }, radius: GRENADES.blastRadius });
    blastAt(state, grenade.pos, GRENADES, state.players[grenade.owner], "thrower");
  }
}

/* ---------------------------------------------------------------- pickups */

/** Nuke: every zombie on the map dies where it stands, and every player gets a flat bonus. */
function nuke(state: SimState, at: Vec): void {
  state.events.push({ type: "nuke", pos: { x: at.x, y: at.y } });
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

function updatePickups(state: SimState, dt: number): void {
  const kept: SimState["pickups"] = [];
  for (const pickup of state.pickups) {
    pickup.left -= dt;
    if (pickup.left <= 0) continue;
    // Whoever walks over it first takes it for the whole party.
    const taker = state.players.find((player) => !isDown(player) && distance(pickup.pos, player.pos) <= PICKUPS.radius + player.radius);
    if (!taker) {
      kept.push(pickup);
      continue;
    }
    state.events.push({ type: "pickup", pos: { ...pickup.pos }, kind: pickup.kind });
    if (pickup.kind === "instakill") state.instaLeft = PICKUPS.instaSeconds;
    else if (pickup.kind === "double") state.doubleLeft = PICKUPS.doubleSeconds;
    else if (pickup.kind === "nuke") nuke(state, taker.pos);
    else if (pickup.kind === "maxammo") {
      refillAmmo(state);
      state.events.push({ type: "maxammo" });
    } else {
      repairEverything(state);
      awardTeam(state, PICKUPS.carpenterBonus);
      state.events.push({ type: "carpenter" });
    }
  }
  state.pickups = kept;
}

export function accuracy(state: SimState): number {
  return state.shotsFired === 0 ? 0 : state.shotsHit / state.shotsFired;
}
