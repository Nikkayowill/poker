import { BOSS, HORDE, LOCKDOWN } from "../content";
import { resolveCircleAgainstWalls } from "../geometry";
import { TOWN_ARENA } from "../town";
import type { LoreLog, SimState, Vec } from "../types";
import { crowdLimit } from "../waves";
import { SPAWN_OFFSETS, wallsWithDoors, enemyDef, random, awardTeam, crowdSize } from "./core";
import { nuke } from "./damage";
import { refillGuns } from "./guns";
import { spawnZombie, spawnEnemy } from "./spawn";

/** The story: notes, fuses, the generator lockdown, the Mayor rising and leaving the valley. */

export function readLog(state: SimState, id: string): void {
  const log = (state.arena.logs ?? []).find((entry) => entry.id === id);
  if (!log) return;
  const first = !state.logs.includes(id);
  if (first) state.logs = [...state.logs, id];
  state.events.push({ type: "log", title: log.title, text: log.text, first });
}

export function collectedLogs(state: SimState): LoreLog[] {
  return state.logs.flatMap((id) => (state.arena.logs ?? []).find((entry) => entry.id === id) ?? []);
}

export function takeFuse(state: SimState, id: string, at: Vec): void {
  const egg = state.arena.egg;
  if (!egg || state.egg.fuses.includes(id)) return;
  state.egg.fuses = [...state.egg.fuses, id];
  state.events.push({ type: "fuse", pos: { ...at }, have: state.egg.fuses.length, of: egg.fuses.length });
}

export function startLockdown(state: SimState): void {
  const egg = state.arena.egg;
  if (!egg || state.egg.stage !== "hunting" || state.egg.fuses.length < egg.fuses.length) return;
  state.egg = { ...state.egg, stage: "lockdown", left: LOCKDOWN.seconds, spawnIn: 0.5 };
  state.power = true;
  const at = egg.generator.pos;
  state.events.push({ type: "power", pos: { ...at } });
  state.events.push({ type: "lockdown" });
}

export function updateLockdown(state: SimState, dt: number): void {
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
  state.egg.stage = state.arena.egg?.boss ? "boss" : "done";
  state.egg.spawnIn = BOSS.riseDelay;
  for (const player of state.players) {
    player.tiers = player.tiers.map(() => 1);
    refillGuns(player);
  }
  const at = gen?.pos ?? state.players[0].pos;
  state.events.push({ type: "eggdone", pos: { ...at } });
  nuke(state, at);
  awardTeam(state, LOCKDOWN.reward.points);
}

function updateBossRise(state: SimState, dt: number): void {
  const egg = state.egg;
  const place = state.arena.egg?.boss;
  if (!place || egg.bossRisen) return;
  egg.spawnIn -= dt;
  if (egg.spawnIn > 0) return;
  egg.bossRisen = true;
  const def = enemyDef(place.enemy);
  spawnEnemy(state, def.id, place.spawn, 0);
  state.events.push({ type: "bossrise", pos: { ...place.spawn }, title: def.boss?.title ?? def.name });
}

export function leaveValley(state: SimState): void {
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
