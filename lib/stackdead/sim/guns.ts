import { PERKS, SHOP } from "../content";
import type { HeldWeapon, PlayerState, SimState } from "../types";
import { WEAPON_SWAP_DELAY, heldWeapon } from "./core";

/** Getting, filling and reloading the guns a player carries. */

export function canReload(player: PlayerState, index: number): boolean {
  const weapon = heldWeapon(player, index);
  if (weapon.trait?.cooldown) return false;
  return player.ammo[index] < weapon.magazineSize && player.reserve[index] > 0;
}

export function startReload(state: SimState, player: PlayerState, weapon: HeldWeapon): void {
  player.reloadLeft = weapon.reloadDuration;
  state.events.push({ type: "reload", player: player.id });
}

export function fillGun(player: PlayerState, slot: number): void {
  const held = heldWeapon(player, slot);
  player.ammo[slot] = held.magazineSize;
  player.reserve[slot] = held.reserve;
}

/** Into its own slot, else a free one, else in place of the gun in hand. */
export function giveGun(player: PlayerState, gunId: string): void {
  const owned = player.weaponIds.indexOf(gunId);
  const slot = owned >= 0 ? owned : player.weaponIds.length < gunSlots(player) ? player.weaponIds.length : player.weaponIndex;
  player.weaponIds[slot] = gunId;
  player.tiers[slot] = 0;
  fillGun(player, slot);
  player.weaponIndex = slot;
  player.reloadLeft = 0;
  player.cooldown = WEAPON_SWAP_DELAY;
}

export function buyGun(state: SimState, player: PlayerState, buyId: string): void {
  const buy = (state.arena.buys ?? []).find((entry) => entry.id === buyId);
  if (!buy) return;
  const owned = player.weaponIds.indexOf(buy.weaponId);
  if (owned >= 0) fillGun(player, owned);
  else giveGun(player, buy.weaponId);
}

export function gunSlots(player: PlayerState): number {
  return SHOP.maxGuns + player.perks.reduce((sum, id) => sum + (PERKS[id].extraGuns ?? 0), 0);
}

export function refillGuns(player: PlayerState): void {
  player.weaponIds.forEach((_id, slot) => fillGun(player, slot));
  player.reloadLeft = 0;
}
