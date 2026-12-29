import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";
import { CITY_HOMES } from "@/lib/stackacres/housing";
import { depthStrips, hitsCityFacade } from "./building-depth";
import { findPath, footClear, preparePaths, steer, tileKey } from "./movement";
import { areaMapOf, type AreaSpecForRoutines } from "./npc-routine";
import { TRUCK_DRIVE_HOURS, TRUCK_ROUTES, truckPoseAt } from "./supply-truck";

interface City extends AreaSpecForRoutines {
  roads: [number, number, number, number][];
  arrivals: Record<string, { x: number; y: number }>;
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
const pathFromSpawn = preparePaths(grid);
const keyAt = (x: number, y: number) => tileKey(Math.floor(x / tile), Math.floor(y / tile));
const centre = (x: number, y: number) => ({ x: (x + 0.5) * tile, y: (y + 0.5) * tile });

it("uses only the pond for terrain collisions", () => {
  expect(city.blocked).toEqual(city.ambient.pond);
});

// Walkability alone can't catch a road ending in a pavement. Check the
// shipped pixels under both traffic lanes as well as the road graph.
it("joins both lanes of every street to Country Road, including the canal crossing", async () => {
  const { data, info } = await sharp("public/stackacres-td/areas/city/ground-0.png")
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([grid.width * tile, grid.height * tile]);
  function asphaltPixels(cx: number, cy: number) {
    let asphalt = 0;
    for (let i = cy - tile / 2; i < cy + tile / 2; i++) {
      for (let j = cx - tile / 2; j < cx + tile / 2; j++) {
        const p = (i * info.width + j) * info.channels;
        const red = data[p];
        if (red > 50 && red < 106 && Math.abs(red - data[p + 1]) < 16 && Math.abs(red - data[p + 2]) < 19) asphalt++;
      }
    }
    return asphalt;
  }
  const streets = new Set<string>();
  const lanes = new Set<string>();
  for (const [left, top, right, bottom] of city.roads) {
    expect((left === right) !== (top === bottom)).toBe(true);
    for (let x = left; x <= right; x += tile) {
      for (let y = top; y <= bottom; y += tile) {
        streets.add(keyAt(x, y));
        for (const offset of [-tile, 0, tile]) {
          const cx = x + (left === right ? offset : 0);
          const cy = y + (top === bottom ? offset : 0);
          const key = keyAt(cx, cy);
          expect(grid.blocked.has(key), key).toBe(false);
          lanes.add(key);
          // Zebra stripes and centre markings can cover half a tile.
          expect(asphaltPixels(cx, cy), key).toBeGreaterThan(tile * tile / 3);
        }
      }
    }
  }

  const start = keyAt(city.spawn.x, city.spawn.y);
  const reached = new Set([start]);
  const ends = [];
  for (const key of reached) {
    const [x, y] = key.split(",").map(Number);
    const next = [tileKey(x - 1, y), tileKey(x + 1, y), tileKey(x, y - 1), tileKey(x, y + 1)].filter(k => streets.has(k));
    if (next.length === 1) ends.push(centre(x, y));
    for (const neighbour of next) reached.add(neighbour);
  }
  expect(reached).toEqual(streets);
  // Only the garage ramp may end away from the boundary.
  expect(ends.filter(p => p.x > 40 && p.x < info.width - 40)).toEqual([{ x: 2200, y: 344 }]);
  const samples = 200;
  for (let i = 0; i <= samples; i++) {
    const hour = 8 + TRUCK_DRIVE_HOURS * i / samples;
    const { x, y } = truckPoseAt(TRUCK_ROUTES.city, hour, 8, 12)!.at;
    if (x < info.width) expect(lanes.has(keyAt(x, y)), `${x},${y}`).toBe(true);
  }
});

it("keeps the hotel forecourt open to the avenue and the market across it", () => {
  const inn = city.props.find(p => p.tag === "inn")!;
  const avenue = city.roads.find(([l, t, r, b]) => t === b && t > inn.y && l < inn.x && r > inn.x)!;
  expect(avenue[1] - 40 - inn.y).toBeGreaterThanOrEqual(6 * tile);
  for (const stall of city.props.filter(p => p.tag?.startsWith("stall:"))) {
    expect(stall.y - stall.ay).toBeGreaterThan(avenue[1] + 40);
  }
  for (let dx = -3; dx < 3; dx++) {
    for (let dy = 0; dy < 4; dy++) {
      expect(footClear(grid, centre(inn.x / tile + dx, inn.y / tile + dy))).toBe(true);
    }
  }
  const step = city.arrivals.lounge;
  const crossing = { x: inn.x, y: avenue[1] };
  expect(findPath(grid, step, crossing)).toEqual([crossing]);
});

it("returns visitors to reachable steps outside their original doors", () => {
  for (const exit of city.exits) {
    if (exit.to === "roadside") continue;
    expect(city.arrivals[exit.to]).toEqual({ x: exit.x + exit.w / 2, y: exit.y + 24 });
  }
  for (const [door, point] of Object.entries(city.arrivals)) {
    expect(footClear(grid, point), door).toBe(true);
    expect(pathFromSpawn(city.spawn, point).at(-1), door).toEqual(point);
  }
});

// Check every destination from the same spawn. Split the 128-row map
// into bands so a slow CI worker can report which section timed out.
const bands = Array.from({ length: Math.ceil(grid.height / 16) }, (_, i) => [16 * i, Math.min(grid.height, 16 * (i + 1)) - 1]);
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
  for (const [tag, x, y] of [["inn", 784, 250], ["gym", 1968, 640], ["grocery", 1528, 240]] as const) {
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
