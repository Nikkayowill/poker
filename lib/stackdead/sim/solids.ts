import { BARRELS } from "../content";
import { buildFlow, type FlowField } from "../flow";
import { cellOf, navGridFor } from "../pathfinding";
import type { SimState, Wall } from "../types";
import { livePlayers, boardsAt } from "./core";

/** What blocks movement, and the path map zombies follow round it. */

const FLOW_REFRESH = 0.25;

interface FlowCache {
  field: FlowField | null;
  walls: Wall[] | null;
  cells: string;
  age: number;
}

const flowCaches = new WeakMap<SimState, FlowCache>();

export function flowFor(state: SimState, dt: number): FlowField {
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

const playerSolidCache = new WeakMap<SimState, { walls: Wall[]; barrels: SimState["barrels"]; count: number; out: Wall[] }>();

/** Zombies do not collide with barrels: their path map knows nothing of them, so they would wedge and stall a round. */
export function playerSolids(state: SimState): Wall[] {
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

export function enemySolids(state: SimState): Wall[] {
  const key = state.barricades.map((barricade) => (barricade.boards > 0 ? "1" : "0")).join("");
  const cached = enemySolidCache.get(state);
  if (cached && cached.walls === state.walls && cached.key === key) return cached.out;
  const out: Wall[] = [...state.walls, ...(state.arena.barricades ?? []).filter((barricade) => boardsAt(state, barricade.id) > 0).map((barricade) => barricade.rect)];
  enemySolidCache.set(state, { walls: state.walls, key, out });
  return out;
}
