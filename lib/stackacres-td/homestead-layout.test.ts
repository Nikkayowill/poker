import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { HOMESTEAD_WALKABLE_ROWS } from "../stackacres/homestead-ground";
import { findPath, tileKey } from "./movement";

type Tile = [number, number];
const yard = JSON.parse(readFileSync("public/stackacres-td/areas/homestead/area.json", "utf8")) as {
  width: number;
  height: number;
  tile: number;
  spawn: { x: number; y: number };
  blocked: Tile[];
  props: { w: number; h: number; blocks: Tile[] }[];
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

it("keeps small yard debris from blocking multiple squares", () => {
  for (const p of yard.props) {
    if (p.w <= 16 && p.h <= 16) expect(p.blocks.length).toBeLessThanOrEqual(1);
  }
  for (const [x, y] of [[14, 23], [16, 23], [37, 6], [40, 4]]) {
    expect(blocked.has(tileKey(x, y))).toBe(false);
  }
});

it.each(yard.exits)("keeps the route to $to open from spawn", exit => {
  const target = { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 };
  expect(findPath(grid, yard.spawn, target).at(-1)).toEqual(target);
});
