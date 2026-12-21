import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { findPath, preparePaths } from "./movement";
import { areaMapOf, daySeed, planDay, type AreaSpecForRoutines } from "./npc-routine";
import { NPC_ROUTINES, NPC_STATIONS } from "./npc-schedules";

const spec = JSON.parse(readFileSync("public/stackacres-td/areas/city/area.json", "utf8")) as AreaSpecForRoutines;
const city = areaMapOf(spec);

it("keeps city routes, corner decisions, walk lengths and seeded schedule timing identical", () => {
  const prepared = { ...city, route: preparePaths(city.grid) };
  for (const name of ["mabel", "cora", "hugo", "tilly", "winnie"]) {
    const plan = (map: typeof city) => planDay(NPC_ROUTINES[name], NPC_STATIONS, { city: map }, 50_000, daySeed(name, 5), 5);
    expect(plan(prepared)).toEqual(plan(city));
  }
});

it("matches the usual search for the same tile, blocked starts and destinations, and outside the map", () => {
  const route = preparePaths(city.grid);
  const [x, y] = spec.blocked[0];
  const blocked = { x: x * spec.tile + 8, y: y * spec.tile + 8 };
  const at = { x: 494, y: 384 };
  for (const p of [at, { x: 492, y: 387 }, blocked, { x: -20, y: 20 }]) {
    expect(route(at, p)).toEqual(findPath(city.grid, at, p));
    expect(route(p, at)).toEqual(findPath(city.grid, p, at));
  }
});
