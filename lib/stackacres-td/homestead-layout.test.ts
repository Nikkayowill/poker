import { cropFieldObstacleKeys, yardObstaclePlacements } from "../stackacres/crop-field-obstacles";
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

it("leaves a large owned canvas for player-designed farms", () => {
  expect(yard.width).toBeGreaterThanOrEqual(96);
  expect(yard.height).toBeGreaterThanOrEqual(72);

  const openTiles = Array.from({ length: yard.height }, (_, y) =>
    Array.from({ length: yard.width }, (_, x) => !blocked.has(tileKey(x, y))).filter(Boolean).length,
  ).reduce((total, row) => total + row, 0);

  // Woodland is cleared over time, but the starting map must already have room
  // for genuinely different farm plans instead of a pre-filled museum layout.
  expect(openTiles).toBeGreaterThan(4_500);
});
