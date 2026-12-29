import { cropFieldObstacleKeys, cropFieldObstaclePlacements, yardObstaclePlacements } from "../stackacres/crop-field-obstacles";
import { placementProblemForArea, type PlacedEmpireBuilding } from "../stackacres/empire-buildings";
import { offLimitsGround } from "../stackacres/building-ground";
import { isWildMapTile } from "../stackacres/hoeable";
import sharp from "sharp";
import { isHomesteadGrass } from "../stackacres/homestead-grass";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { HOMESTEAD_WALKABLE_ROWS } from "../stackacres/homestead-ground";
import { advance, findPath, inDoorway, tileKey } from "./movement";

type Tile = [number, number];
const yard = JSON.parse(readFileSync("public/stackacres-td/areas/homestead/area.json", "utf8")) as {
  width: number;
  height: number;
  tile: number;
  spawn: { x: number; y: number };
  blocked: Tile[];
  ambient: { pond: Tile[] };
  props: { tag?: string; frame: string; flat?: boolean; x: number; y: number; ax: number; ay: number; w: number; h: number; blocks: Tile[] }[];
  exits: { to: string; x: number; y: number; w: number; h: number }[];
};
const blocked = new Set([...yard.blocked, ...yard.props.flatMap(p => p.blocks)].map(([x, y]) => tileKey(x, y)));
const grid = { ...yard, blocked };

it("keeps the farm's static movement grid in sync with the game, including both pier lanes", () => {
  const rows = Array.from({ length: yard.height }, (_, y) =>
    Array.from({ length: yard.width }, (_, x) => blocked.has(tileKey(x, y)) ? "0" : "1").join(""),
  );
  expect(rows).toEqual(HOMESTEAD_WALKABLE_ROWS);
  for (let y = 5; y < 12; y++) expect(rows[y].slice(24, 26)).toBe("11");
});

it.each(yard.exits)("keeps the route to $to open from spawn", exit => {
  const target = { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 };
  expect(findPath(grid, yard.spawn, target).at(-1)).toEqual(target);
});

it("a walk from the porch to the kitchen garden brushes the front door, which isn't where it ends", () => {
  const width = yard.width * yard.tile;
  const door = yard.exits.find(exit => exit.to === "farmhouse")!;
  let at = { x: 328, y: 352 };
  let path = findPath(grid, at, { x: 135, y: 285 });
  const goal = path.at(-1)!;
  let brushed = false;
  while (path.length > 0) {
    ({ at, path } = advance(at, path, 2));
    brushed ||= inDoorway(door, at, width);
  }
  expect(brushed).toBe(true);
  expect(inDoorway(door, goal, width)).toBe(false);
  expect(inDoorway(door, { x: door.x + door.w / 2, y: door.y + door.h / 2 }, width)).toBe(true);
});

it("starts with a house and two small counters and keeps every exit reachable before clearing", () => {
  expect(yard.props.some(p => p.tag === "old-coop" || p.tag === "windmill")).toBe(false);
  for (const service of ["barn", "workshop"]) {
    expect(yard.props.find(p => p.tag === service)?.w).toBeLessThanOrEqual(3 * yard.tile);
  }
  const fresh = { ...grid, blocked: new Set([...blocked, ...cropFieldObstacleKeys(new Set())]) };
  for (const exit of yard.exits) {
    const goal = { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 };
    expect(findPath(fresh, yard.spawn, goal).at(-1)).toEqual(goal);
  }
  for (const piece of yardObstaclePlacements) {
    expect(blocked.has(tileKey(piece.tx, piece.ty))).toBe(false);
    expect(isHomesteadGrass(piece.tx, piece.ty)).toBe(true);
  }
});

it("exports a full 2x terrain sheet and over 7,000 cultivable tiles outside paid acres", async () => {
  const ground = await sharp("public/stackacres-td/areas/homestead/ground-0.png").metadata();
  expect([ground.width, ground.height]).toEqual([yard.width * yard.tile * 2, yard.height * yard.tile * 2]);
  let owned = 0;
  for (let y = 0; y < yard.height; y++) for (let x = 0; x < yard.width; x++) {
    if (isHomesteadGrass(x, y) && !isWildMapTile(x, y)) owned++;
  }
  expect(owned).toBeGreaterThan(7000);
});

it("lets a fresh farmer approach every tree, rock and branch, including the far bank", () => {
  const debris = [...yardObstaclePlacements, ...cropFieldObstaclePlacements()];
  const closed = new Set([...blocked, ...cropFieldObstacleKeys(new Set())]);
  const start: Tile = [Math.floor(yard.spawn.x / yard.tile), Math.floor(yard.spawn.y / yard.tile)];
  const queue = [start];
  const seen = new Set([tileKey(...start)]);
  const neighbors = (x: number, y: number): Tile[] => [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
  for (const [x, y] of queue) {
    for (const [a, b] of neighbors(x, y)) {
      const key = tileKey(a, b);
      if (a < 0 || b < 0 || a >= yard.width || b >= yard.height || closed.has(key) || seen.has(key)) continue;
      seen.add(key);
      queue.push([a, b]);
    }
  }
  expect(closed.size).toBe(blocked.size + debris.length);
  expect(debris.filter(p => !neighbors(p.tx, p.ty).some(t => seen.has(tileKey(...t))))).toEqual([]);
  expect(seen.size + closed.size).toBe(yard.width * yard.height);
  expect(debris.filter(p => p.kind === "tree").length).toBeGreaterThan(300);
});

it("supports over a million arrangements of five different pieces after clearing", () => {
  // These are test coordinates only. Verify every piece with all other sites
  // occupied by the largest footprint. Removing any of them only opens routes.
  const sites: PlacedEmpireBuilding[] = [5, 19, 36, 48, 57].flatMap(ty =>
    [64, 72, 80, 88].map(tx => ({ id: tileKey(tx, ty), area: "homestead", kind: "barn", tx, ty })),
  );
  const kinds = ["barn", "coop", "stall", "tractor", "woodshed"] as const;
  const unowned = offLimitsGround("homestead", new Set());
  for (const { tx, ty, id } of sites) {
    for (const kind of kinds) {
      expect(placementProblemForArea("homestead", kind, tx, ty, sites, id, [], new Set(), unowned), `${kind} at ${id}`).toBeNull();
    }
  }
  expect(kinds.reduce((count, _, i) => count * (sites.length - i), 1)).toBeGreaterThan(1_000_000);
});
