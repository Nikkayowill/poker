import { BARRELS, BARRICADE, BURN, PICKUPS, PUDDLES } from "../content";
import { distance, segmentCircleHit } from "../geometry";
import type { SpitState, PlayerState, SimState } from "../types";
import { isDown, livePlayers, awardTeam, wallAlong } from "./core";
import { damagePlayer, damageEnemy, nuke } from "./damage";
import { refillGuns } from "./guns";

/** Things on the ground or lingering: fire, acid, power-ups and barrels. */

export function updateStatuses(state: SimState, dt: number): void {
  for (const enemy of state.enemies) {
    if (!enemy.burning || enemy.health <= 0) continue;
    enemy.burning = Math.max(0, enemy.burning - dt);
    damageEnemy(state, enemy, BURN.perSecond * dt, enemy.pos, null, enemy.burnBy === undefined ? null : state.players[enemy.burnBy]);
  }
  state.enemies = state.enemies.filter((enemy) => enemy.health > 0);
}

function repairEverything(state: SimState): void {
  for (const barricade of state.barricades) {
    barricade.boards = BARRICADE.boards;
    barricade.fix = 0;
  }
}

export function updatePuddles(state: SimState, dt: number): void {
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

export function updateSpits(state: SimState, dt: number): void {
  if (state.spits.length === 0) return;
  const alive: SpitState[] = [];
  for (const glob of state.spits) {
    const speed = Math.hypot(glob.vel.x, glob.vel.y);
    const length = Math.min(speed * dt, glob.left);
    const scale = speed > 0 ? length / speed : 0;
    const from = glob.pos;
    const to = { x: from.x + glob.vel.x * scale, y: from.y + glob.vel.y * scale };
    const wallT = wallAlong(state, from, to);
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
      state.events.push({ type: "spitburst", pos: { ...to }, hit: false });
      continue;
    }
    alive.push(glob);
  }
  state.spits = alive;
}

export function restockBarrels(state: SimState): void {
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

export function updatePickups(state: SimState, dt: number): void {
  const kept: SimState["pickups"] = [];
  for (const pickup of state.pickups) {
    pickup.left -= dt;
    if (pickup.left <= 0) continue;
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
      state.players.forEach(refillGuns);
      state.events.push({ type: "maxammo" });
    } else {
      repairEverything(state);
      awardTeam(state, PICKUPS.carpenterBonus);
      state.events.push({ type: "carpenter" });
    }
  }
  state.pickups = kept;
}
