// Small arenas and helpers the sim tests share.
import { ENEMIES } from "../content";
import { NO_INPUT, step, STEP_SECONDS } from ".";
import type { Arena, EnemyState, PlayerInput, SimState } from "../types";

/** A bare field with one spawn in the corner, so a scenario is about the rules and not the map. */
export function field(over: Partial<Arena> = {}): Arena {
  return {
    width: 1000,
    height: 1000,
    walls: [],
    rooms: [],
    props: [],
    spawns: [{ x: 900, y: 900 }],
    ground: { key: "g", scale: 1 },
    playerSpawn: { x: 100, y: 100 },
    ...over,
  };
}

/**
 * One room with a boarded window in its north wall, a gun on the wall and a yard outside.
 *
 *   spawn (500,150)
 *   ---- window (450..550, y 300) ----
 *   |          room (324..676)       |
 *   |  player (500,500)  smg (500,580)
 */
export function house(over: Partial<Arena> = {}): Arena {
  return field({
    walls: [
      { x: 300, y: 300, w: 150, h: 24 },
      { x: 550, y: 300, w: 150, h: 24 },
      { x: 300, y: 676, w: 400, h: 24 },
      { x: 300, y: 300, w: 24, h: 400 },
      { x: 676, y: 300, w: 24, h: 400 },
    ],
    rooms: [{ id: "in", rect: { x: 324, y: 324, w: 352, h: 352 } }],
    spawns: [{ x: 500, y: 150 }],
    playerSpawn: { x: 500, y: 500 },
    startRoom: "in",
    barricades: [{ id: "w", rect: { x: 450, y: 300, w: 100, h: 24 }, normal: { x: 0, y: -1 }, room: "in", spawn: { x: 500, y: 150 } }],
    buys: [{ id: "b-smg", weaponId: "smg", pos: { x: 500, y: 580 }, face: { x: 500, y: 676 }, cost: 1000, ammoCost: 500, room: "in" }],
    ...over,
  });
}

export function run(state: SimState, seconds: number, input: PlayerInput = NO_INPUT): void {
  const steps = Math.round(seconds / STEP_SECONDS);
  for (let i = 0; i < steps; i += 1) step(state, [input]);
}

/** Puts a zombie in by hand. A scenario with hand-placed zombies has no waves of its own. */
export function zombie(state: SimState, defId: string, x: number, y: number): EnemyState {
  const def = ENEMIES[defId];
  state.wave.breakLeft = 1e9;
  const enemy: EnemyState = { id: state.nextId++, defId, pos: { x, y }, facing: 0, health: def.health, maxHealth: def.health, cooldown: 0, hurt: 0, stagger: 0, strike: 0 };
  state.enemies.push(enemy);
  return enemy;
}

/** Holds the first wave back for good, so a scenario is only about the zombies it sets up. */
export function noWaves(state: SimState): SimState {
  state.wave.breakLeft = 1e9;
  return state;
}

/** Skips the quiet before the first wave so the next step starts it. */
export function startFirstWave(state: SimState): void {
  state.wave.breakLeft = STEP_SECONDS / 2;
}

export const aimAt = (state: SimState, x: number, y: number): number => Math.atan2(y - state.players[0].pos.y, x - state.players[0].pos.x);

export const press: PlayerInput = { ...NO_INPUT, interact: true };
