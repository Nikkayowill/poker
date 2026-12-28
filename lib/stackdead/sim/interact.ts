import { BARRICADE, BOX, GRENADES, PACK, PERKS, POINTS, REVIVE, SHOP } from "../content";
import { distance, resolveCircleAgainstWalls } from "../geometry";
import type { Barricade, PlayerState, SecretRoom, SimState, Vec, WallBuy } from "../types";
import { weaponAt } from "../weapons";
import { WEAPON_SWAP_DELAY, wallsWithDoors, enemyDef, heldWeapon, currentWeapon, isDown, random, awardPoints, rectCentre, rectDistance, roomOpen, boardsAt, fuseGuarded } from "./core";
import { fillGun, giveGun, buyGun } from "./guns";
import { readLog, takeFuse, startLockdown, leaveValley } from "./quest";
import { playerSolids } from "./solids";

/** The USE button: what is in reach, what it costs and what pressing it does. */

const PORTAL_SPACING = 28;

/** What is being worked on this step; progress on anything else starts over. */
export interface Work {
  repairing: Set<string>;
  reviving: Set<number>;
}

function revivePlayer(state: SimState, by: PlayerState, player: PlayerState): void {
  player.health = player.maxHealth * REVIVE.health;
  player.revive = 0;
  player.bleedLeft = 0;
  player.sinceHurt = 0;
  player.interactHeld = false;
  state.events.push({ type: "revive", player: by.id, target: player.id, pos: { ...player.pos } });
}

function zombieAtWindow(state: SimState, barricade: Barricade): boolean {
  return state.enemies.some((enemy) => rectDistance(enemy.pos, barricade.rect) < enemyDef(enemy.defId).radius + 8);
}

type InteractionKind = "revive" | "repair" | "gun" | "ammo" | "grenade" | "door" | "pack" | "perk" | "log" | "fuse" | "generator" | "exit" | "portal" | "box";

export interface Interaction {
  kind: InteractionKind;
  id: string;
  label: string;
  cost: number;
  affordable: boolean;
  /** Why it is turned down, when that is not the price. */
  locked?: "power" | "fuses" | "owner" | "full" | "spinning";
  pos: Vec;
}

function ammoPrice(player: PlayerState, slot: number, base: number): number {
  const weapon = heldWeapon(player, slot);
  return weapon.tier > 0 ? Math.round(base * weapon.upgrade.ammoCostMult) : base;
}

function describeBuy(player: PlayerState, buy: WallBuy): Interaction {
  const at = player.weaponIds.indexOf(buy.weaponId);
  if (at < 0) {
    return { kind: "gun", id: buy.id, label: weaponAt(buy.weaponId, 0).name, cost: buy.cost, affordable: player.points >= buy.cost, pos: buy.pos };
  }
  const weapon = heldWeapon(player, at);
  const cost = ammoPrice(player, at, buy.ammoCost);
  const full = player.ammo[at] >= weapon.magazineSize && player.reserve[at] >= weapon.reserve;
  return { kind: "ammo", id: buy.id, label: `${weapon.name} ammo`, cost, affordable: !full && player.points >= cost, locked: full ? "full" : undefined, pos: buy.pos };
}

function describeBox(state: SimState, player: PlayerState, secret: SecretRoom): Interaction {
  const box = state.box;
  const item = { kind: "box", id: "box", label: "Mystery Box", cost: 0, affordable: false, pos: secret.box.face } as const;
  if (!box) return { ...item, cost: secret.boxCost, affordable: player.points >= secret.boxCost };
  if (box.rolling > 0) return { ...item, label: "Spinning", locked: "spinning" };
  if (box.owner !== player.id) return { ...item, label: "Someone else's gun", locked: "owner" };
  return { ...item, label: `Take the ${weaponAt(box.gun, 0).name}`, affordable: true };
}

export function interactionFor(state: SimState, player: PlayerState): Interaction | null {
  const { arena } = state;
  if (isDown(player)) return null;
  const to = (pos: Vec): number => distance(player.pos, pos);
  let downed: PlayerState | null = null;
  for (const other of state.players) {
    if (other === player || !isDown(other) || other.out || to(other.pos) > REVIVE.reach) continue;
    if (!downed || to(other.pos) < to(downed.pos)) downed = other;
  }
  if (downed) return { kind: "revive", id: String(downed.id), label: "Revive", cost: 0, affordable: true, pos: downed.pos };

  let best: Interaction | null = null;
  let bestAway = Infinity;
  type Offer = Omit<Interaction, "cost" | "affordable"> & Partial<Interaction>;
  const offer = (item: Offer, away = to(item.pos), reach = SHOP.reach): void => {
    if (away > reach || away >= bestAway) return;
    best = { cost: 0, affordable: true, ...item };
    bestAway = away;
  };
  const sell = (item: Offer & { cost: number }, away?: number): void => offer({ ...item, affordable: player.points >= item.cost }, away);
  const unpowered = (item: Pick<Interaction, "kind" | "id" | "pos">, away?: number): void => offer({ ...item, label: "Needs power", affordable: false, locked: "power" }, away);

  for (const buy of arena.buys ?? []) if (roomOpen(state, buy.room)) offer(describeBuy(player, buy));
  for (const crate of arena.grenadeBuys ?? []) {
    if (!roomOpen(state, crate.room)) continue;
    const item = { kind: "grenade", id: crate.id, pos: crate.pos } as const;
    if (player.grenades >= GRENADES.carry) offer({ ...item, label: "Frags full", affordable: false, locked: "full" });
    else sell({ ...item, label: "Frag grenade", cost: GRENADES.cost });
  }
  for (const machine of arena.packs ?? []) {
    const held = currentWeapon(player);
    if (!roomOpen(state, machine.room) || held.tier > 0 || held.special) continue;
    const item = { kind: "pack", id: machine.id, pos: machine.pos } as const;
    if (state.power) sell({ ...item, label: `${PACK.label} ${held.upgrade.name}`, cost: machine.cost });
    else unpowered(item);
  }
  for (const machine of arena.perks ?? []) {
    if (!roomOpen(state, machine.room) || player.perks.includes(machine.perk)) continue;
    const perk = PERKS[machine.perk];
    const price = state.power ? perk.cost : perk.earlyCost;
    const item = { kind: "perk", id: machine.id, pos: machine.pos } as const;
    if (price === undefined) unpowered(item);
    else sell({ ...item, label: perk.name, cost: price });
  }
  for (const log of arena.logs ?? []) if (roomOpen(state, log.room)) offer({ kind: "log", id: log.id, label: `Read ${log.title}`, pos: log.pos });
  const egg = arena.egg;
  if (egg) {
    for (const fuse of egg.fuses) {
      if (state.egg.fuses.includes(fuse.id) || !roomOpen(state, fuse.room) || fuseGuarded(state, fuse.id)) continue;
      offer({ kind: "fuse", id: fuse.id, label: "Take the fuse", pos: fuse.pos });
    }
    const gen = egg.generator;
    if (state.egg.stage === "hunting" && roomOpen(state, gen.room)) {
      const have = state.egg.fuses.length;
      const item = { kind: "generator", id: "generator", pos: gen.pos } as const;
      if (have >= egg.fuses.length) offer({ ...item, label: "Install the fuses: power on, lockdown starts" });
      else offer({ ...item, label: `Generator needs fuses ${have}/${egg.fuses.length}`, affordable: false, locked: "fuses" });
    }
    if (egg.exit && state.egg.stage === "done" && roomOpen(state, egg.exit.room)) offer({ kind: "exit", id: "exit", label: "Leave the valley", pos: egg.exit.pos });
  }
  for (const door of arena.doors ?? []) {
    if (state.doorsOpen.includes(door.id)) continue;
    const away = rectDistance(player.pos, door.rect);
    const item = { kind: "door", id: door.id, pos: rectCentre(door.rect) } as const;
    if (door.needsPower && !state.power) unpowered(item, away);
    else sell({ ...item, label: door.label, cost: door.cost }, away);
  }
  const secret = arena.secret;
  if (secret && state.secret) {
    offer({ kind: "portal", id: "back", label: "Step back through", pos: secret.back });
    offer(describeBox(state, player, secret), to(secret.box.pos), SHOP.reach + 12);
  } else if (secret && state.egg.stage === "done" && roomOpen(state, secret.portalRoom)) {
    offer({ kind: "portal", id: "in", label: "Step into the portal", pos: secret.portal });
  }
  for (const barricade of arena.barricades ?? []) {
    if (boardsAt(state, barricade.id) >= BARRICADE.boards || !roomOpen(state, barricade.room)) continue;
    const away = rectDistance(player.pos, barricade.rect);
    const reach = player.radius + BARRICADE.reach;
    if (away <= reach && !zombieAtWindow(state, barricade)) offer({ kind: "repair", id: barricade.id, label: "Rebuild", pos: rectCentre(barricade.rect) }, away, reach);
  }
  return best;
}

export function interactWithNearby(state: SimState, player: PlayerState, held: boolean, dt: number, work: Work): void {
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
    state.events.push({ type: "denied", player: player.id, reason: target.locked ?? "points" });
    return;
  }
  player.points -= target.cost;
  switch (target.kind) {
    case "portal":
      return enterPortal(state, target.id === "in");
    case "box":
      return spinBox(state, player, target.pos);
    case "log":
      return readLog(state, target.id);
    case "fuse":
      return takeFuse(state, target.id, target.pos);
    case "generator":
      return startLockdown(state);
    case "exit":
      return leaveValley(state);
    case "perk":
      return buyPerk(state, player, target.id, target.pos);
    case "pack":
      return packHeldGun(state, player, target.pos);
    case "grenade":
      player.grenades = Math.min(GRENADES.carry, player.grenades + 1);
      break;
    case "door":
      openDoor(state, target.id);
      break;
    case "gun":
    case "ammo":
      buyGun(state, player, target.id);
  }
  state.events.push({ type: "buy", player: player.id, what: target.kind });
}

function enterPortal(state: SimState, entering: boolean): void {
  const secret = state.arena.secret;
  if (!secret) return;
  const to = entering ? secret.arrive : secret.returnTo;
  state.secret = entering;
  if (!entering) state.box = null;
  const solids = playerSolids(state);
  for (const player of state.players) {
    const from = { ...player.pos };
    const side = (player.id - (state.players.length - 1) / 2) * PORTAL_SPACING;
    player.pos = { x: to.x + side, y: to.y };
    resolveCircleAgainstWalls(player.pos, player.radius, solids);
    player.cooldown = WEAPON_SWAP_DELAY;
    state.events.push({ type: "portal", player: player.id, from, to: { ...player.pos }, inside: entering });
  }
}

function spinBox(state: SimState, player: PlayerState, at: Vec): void {
  const secret = state.arena.secret;
  if (!secret) return;
  const box = state.box;
  if (box) {
    giveGun(player, box.gun);
    state.events.push({ type: "boxtake", player: player.id, pos: { ...secret.box.pos }, name: weaponAt(box.gun, 0).name, taken: true });
    state.box = null;
    return;
  }
  const fresh = secret.guns.filter((id) => !player.weaponIds.includes(id));
  const pool = fresh.length > 0 ? fresh : secret.guns;
  const gun = pool[Math.floor(random(state) * pool.length)];
  state.box = { owner: player.id, gun, rolling: BOX.spinSeconds, offer: BOX.offerSeconds };
  state.events.push({ type: "boxspin", pos: { ...at }, seconds: BOX.spinSeconds });
}

export function updateBox(state: SimState, dt: number): void {
  const box = state.box;
  const secret = state.arena.secret;
  if (!box || !secret) return;
  if (box.rolling > 0) {
    box.rolling = Math.max(0, box.rolling - dt);
    if (box.rolling === 0) state.events.push({ type: "boxland", pos: { ...secret.box.pos }, name: weaponAt(box.gun, 0).name });
    return;
  }
  box.offer -= dt;
  if (box.offer <= 0) {
    state.events.push({ type: "boxtake", player: box.owner, pos: { ...secret.box.pos }, name: weaponAt(box.gun, 0).name, taken: false });
    state.box = null;
  }
}

function buyPerk(state: SimState, player: PlayerState, machineId: string, at: Vec): void {
  const machine = (state.arena.perks ?? []).find((entry) => entry.id === machineId);
  if (!machine || player.perks.includes(machine.perk)) return;
  const perk = PERKS[machine.perk];
  player.perks = [...player.perks, machine.perk];
  if (perk.maxHealthMult) {
    player.maxHealth *= perk.maxHealthMult;
    player.health = player.maxHealth;
  }
  state.events.push({ type: "perk", player: player.id, pos: { ...at }, perk: machine.perk, name: perk.name });
}

function packHeldGun(state: SimState, player: PlayerState, at: Vec): void {
  const slot = player.weaponIndex;
  player.tiers[slot] = 1;
  state.stats.packed = true;
  fillGun(player, slot);
  player.reloadLeft = 0;
  player.cooldown = WEAPON_SWAP_DELAY;
  state.events.push({ type: "pack", player: player.id, pos: { ...at }, name: currentWeapon(player).name });
}

function openDoor(state: SimState, doorId: string): void {
  if (state.doorsOpen.includes(doorId)) return;
  state.doorsOpen = [...state.doorsOpen, doorId];
  state.walls = wallsWithDoors(state.arena, state.doorsOpen);
}
