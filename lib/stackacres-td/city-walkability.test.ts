import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { CITY_HOMES } from "@/lib/stackacres/housing";
import { depthStrips, hitsCityFacade } from "./building-depth";
import { findPath, footClear, preparePaths, steer, tileKey } from "./movement";
import { areaMapOf, type AreaSpecForRoutines } from "./npc-routine";

interface City extends AreaSpecForRoutines {
  spawn: { x: number; y: number };
  zones: { tag: string; x: number; y: number; w: number; h: number }[];
  ambient: { pond: [number, number][] };
  props: {
    frame: string; tag?: string; x: number; y: number; ax: number; ay: number;
    w: number; h: number; blocks: [number, number][];
  }[];
}

const city: City = JSON.parse(readFileSync("public/stackacres-td/areas/city/area.json", "utf8"));
const { grid } = areaMapOf(city);
const { tile } = grid;
const centre = (x: number, y: number) => ({ x: (x + 0.5) * tile, y: (y + 0.5) * tile });

it("uses only the pond for terrain collisions", () => {
  expect(city.blocked).toEqual(city.ambient.pond);
});

// Check every destination from the same spawn. Split the 128-row map
// into bands so a slow CI worker can report which section timed out.
const bands = Array.from({ length: Math.ceil(grid.height / 16) }, (_, i) => [16 * i, Math.min(grid.height, 16 * (i + 1)) - 1]);
const pathFromSpawn = preparePaths(grid);
it.each(bands)("reaches all open tiles and neighbours in city rows %i to %i", { timeout: 20_000 }, (first, last) => {
  const failures: string[] = [];
  for (let y = first; y <= last; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (grid.blocked.has(tileKey(x, y))) continue;
      const at = centre(x, y);
      const end = pathFromSpawn(city.spawn, at).at(-1);
      if (!footClear(grid, at) || end?.x !== at.x || end.y !== at.y) failures.push(tileKey(x, y));
      for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const next = centre(x + dx, y + dy);
        if (!footClear(grid, next)) continue;
        const step = steer(grid, at, { x: dx, y: dy }, tile);
        if (step.x !== next.x || step.y !== next.y) failures.push(`${x},${y} toward ${dx},${dy}`);
      }
    }
  }
  expect(failures).toEqual([]);
});

it("leaves all upper floors walkable and tappable, with an uninterrupted lane behind each facade", () => {
  const buildings = city.props.filter(p => p.tag && p.h >= 8 * tile);
  expect(buildings).toHaveLength(19 + CITY_HOMES.length);
  for (const p of buildings) {
    const left = Math.min(...p.blocks.map(([x]) => x));
    const right = Math.max(...p.blocks.map(([x]) => x));
    const back = Math.min(...p.blocks.map(([, y]) => y));
    const top = Math.max(0, Math.ceil((p.y - p.ay) / tile - 0.5));
    expect(back - top, p.tag).toBeGreaterThanOrEqual(3);
    const strips = depthStrips({ left: p.x - p.ax, right: p.x - p.ax + p.w, baseY: p.y, backY: p.y - p.ay, tile, blocks: p.blocks });
    for (let x = left; x <= right; x++) {
      for (let y = top; y < back; y++) {
        const at = centre(x, y);
        expect(footClear(grid, at), `${p.tag} at ${x},${y}`).toBe(true);
        expect(hitsCityFacade(p, at, tile), p.tag).toBe(false);
      }
    }
    const start = centre(left, back - 1), end = centre(right, back - 1);
    expect(findPath(grid, start, end), p.tag).toEqual([end]);
    expect(steer(grid, start, { x: 1, y: 0 }, end.x - start.x), p.tag).toEqual(end);
    expect(strips.some(s => s.x0 <= p.x && p.x < s.x1 && s.depth > start.y), p.tag).toBe(true);
    expect(hitsCityFacade(p, { x: p.x, y: p.y - 8 }, tile), p.tag).toBe(true);
  }
});

it("keeps the inn, gym upgrade and grocery entrance tappable", () => {
  for (const [tag, x, y] of [["inn", 298, 486], ["gym", 1160, 308], ["grocery", 560, 384]] as const) {
    const building = city.props.find(p => p.tag === tag)!;
    expect(hitsCityFacade(building, { x, y }, tile), tag).toBe(true);
  }
});

it("has a reachable front step for each purchasable home", () => {
  const houses = city.props.filter(p => p.tag?.startsWith("home:"));
  expect(houses.map(p => p.tag).sort()).toEqual(CITY_HOMES.map(id => "home:" + id).sort());
  const path = preparePaths(grid);
  for (const house of houses) {
    const door = city.zones.find(z => z.tag === house.tag!.replace("home:", "door:"))!;
    const step = { x: door.x + door.w / 2, y: door.y + door.h + 12 };
    expect(path(city.spawn, step).at(-1), house.tag).toEqual(step);
  }
});

it("marks every home and room on the city map once", () => {
  const overview = JSON.parse(readFileSync("public/stackacres-td/map/overview.json", "utf8")).areas.city;
  expect(overview.homes.map((h: { id: string }) => h.id).sort()).toEqual([...CITY_HOMES].sort());
  for (const id of CITY_HOMES) {
    const door = city.zones.find(z => z.tag === "door:" + id)!;
    expect(overview.homes).toContainEqual({ id, x: (door.x + door.w / 2) / tile, y: (door.y + door.h) / tile });
  }
  const doors = overview.labels.map((l: { door?: string }) => l.door).filter(Boolean);
  expect(doors.sort()).toEqual(["inn", ...city.exits.map(e => e.to).filter(to => to !== "roadside")].sort());
});

it("aligns animated storefronts with reachable steps and garden water with solid basins", () => {
  type Loop = { door?: string; replaces?: string; x: number; y: number; frames: string[] };
  const { anims }: { anims: Loop[] } = JSON.parse(readFileSync("public/stackacres-td/areas/city/anims.json", "utf8"));
  const shops = anims.filter(a => a.door === "mall" || a.door === "bakeshop" || a.door === "bakery");
  expect(shops.map(a => a.door).sort()).toEqual(["bakery", "bakeshop", "mall", "mall"]);
  for (const loop of shops) {
    const shop = city.props.find(p => p.tag === loop.door)!;
    expect(hitsCityFacade(shop, { x: loop.x, y: loop.y - 12 }, tile), loop.door).toBe(true);
    expect(footClear(grid, { x: loop.x, y: loop.y + 12 }), loop.door).toBe(true);
    expect(new Set(loop.frames).size).toBeGreaterThan(1);
  }
  const basins = city.props.filter(p => p.frame.startsWith("district-fountain-"));
  expect(basins).toHaveLength(4);
  for (const basin of basins) {
    const water = anims.find(a => a.replaces === basin.frame && a.x === basin.x && a.y === basin.y);
    expect(new Set(water?.frames).size).toBeGreaterThan(1);
    expect(basin.blocks.length).toBeGreaterThan(0);
  }
});
