import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { findPath, preparePaths } from "./movement";
import { areaMapOf, type AreaSpecForRoutines } from "./npc-routine";

const spec = JSON.parse(readFileSync("public/stackacres-td/areas/city/area.json", "utf8")) as AreaSpecForRoutines;
const city = areaMapOf(spec);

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
