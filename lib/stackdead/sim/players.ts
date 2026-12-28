import { GRENADES, REGEN } from "../content";
import { resolveCircleAgainstWalls } from "../geometry";
import type { PlayerInput, PlayerState, SimState, Wall } from "../types";
import { WEAPON_SWAP_DELAY, heldWeapon, currentWeapon, isDown, livePlayers } from "./core";
import { canReload, startReload, refillGuns } from "./guns";
import { type Work, interactWithNearby } from "./interact";
import { playerSolids } from "./solids";
import { fireWeapon, swingKnife, throwGrenade } from "./weapons-fire";

/** One player's turn in a step: moving, reloading, firing, bleeding out and coming back. */

const MOVING_THRESHOLD = 0.1;
const RESPAWN_RING = 44;
const COOL_IDLE = 0.35;
const DRY_CLICK_GAP = 0.4;

export function updateDowned(state: SimState, work: Work, dt: number): void {
  for (const player of state.players) {
    if (!isDown(player) || player.out) continue;
    if (work.reviving.has(player.id)) continue;
    player.revive = 0;
    player.bleedLeft -= dt;
    if (player.bleedLeft > 0) continue;
    player.bleedLeft = 0;
    player.out = true;
    state.events.push({ type: "bleedout", player: player.id });
  }
}

export function respawnPlayer(state: SimState, player: PlayerState): void {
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
  player.ammo = [];
  player.reserve = [];
  refillGuns(player);
  player.grenades = GRENADES.start;
  player.cooldown = WEAPON_SWAP_DELAY;
  player.sinceHurt = 99;
  player.bleedLeft = 0;
  player.revive = 0;
  player.out = false;
  state.events.push({ type: "respawn", player: player.id, pos: { ...player.pos } });
}

export function updatePlayer(state: SimState, player: PlayerState, input: PlayerInput, dt: number, solids: Wall[], work: Work): void {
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
  if (cool && player.sinceShot > COOL_IDLE) player.ammo[index] = Math.min(weapon.magazineSize, player.ammo[index] + cool.regen * dt);

  if (input.reload && canReload(player, index)) {
    startReload(state, player, weapon);
    return;
  }

  if (input.fire && player.cooldown <= 0) {
    if (player.ammo[index] <= 0) {
      if (canReload(player, index)) startReload(state, player, weapon);
      else {
        player.cooldown = DRY_CLICK_GAP;
        state.events.push({ type: "dry", player: player.id });
      }
      return;
    }
    fireWeapon(state, player, weapon);
  }
}
