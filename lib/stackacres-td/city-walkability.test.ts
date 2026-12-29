import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";
import { CITY_HOMES } from "@/lib/stackacres/housing";
import { NPC_STATIONS } from "./npc-schedules";
import { depthStrips, hitsCityFacade } from "./building-depth";
import { findPath, footClear, preparePaths, steer, tileKey } from "./movement";
import { areaMapOf, type AreaSpecForRoutines } from "./npc-routine";
import { TRUCK_DRIVE_HOURS, TRUCK_ROUTES, truckPoseAt } from "./supply-truck";

interface City extends AreaSpecForRoutines {
  roads: [number, number][][];
  arrivals: Record<string, { x: number; y: number }>;
  spawn: { x: number; y: number };
  zones: { tag: string; x: number; y: number; w: number; h: number }[];
  ambient: { pond: [number, number][] };
  props: {
    revival?: { institution: string };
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

// Trace the asphalt on the shipped PNG. A pedestrian can cross a grass
// seam even if the road compiler forgot to join two stretches of street.
it("connects the roundabout, garage and fire station to the arrival road", async () => {
  const { data, info } = await sharp("public/stackacres-td/areas/city/ground-0.png")
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height]).toEqual([grid.width * tile, grid.height * tile]);
  const surface = new Set<string>();
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const key = tileKey(x, y);
      if (grid.blocked.has(key)) continue;
      let asphalt = 0;
      for (let i = y * tile; i < (y + 1) * tile; i++) {
        for (let j = x * tile; j < (x + 1) * tile; j++) {
          const p = (i * info.width + j) * info.channels;
          const red = data[p];
          if (red > 50 && red < 106 && Math.abs(red - data[p + 1]) < 16 && Math.abs(red - data[p + 2]) < 19) asphalt++;
        }
      }
      // Zebra stripes and centre markings can cover half a tile.
      if (asphalt > tile * tile / 3) surface.add(key);
    }
  }
  const reached = new Set([keyAt(city.spawn.x, city.spawn.y)]);
  for (const key of reached) {
    const [x, y] = key.split(",").map(Number);
    for (const k of [tileKey(x - 1, y), tileKey(x + 1, y), tileKey(x, y - 1), tileKey(x, y + 1)]) {
      if (surface.has(k)) reached.add(k);
    }
  }
  for (const [x, y] of [[75, 43], [118, 26], [109, 92], [123, 48]]) {
    expect(reached.has(tileKey(x, y))).toBe(true);
  }
  for (const road of city.roads) {
    for (let i = 1; i < road.length; i++) {
      const [x, y] = road[i - 1];
      const dx = road[i][0] - x, dy = road[i][1] - y;
      const length = Math.hypot(dx, dy);
      for (let d = 0; d < length; d += 0.25) {
        for (const lane of [-1, 0, 1]) {
          const key = tileKey(Math.floor(x + (dx * d + lane * dy) / length), Math.floor(y + (dy * d - lane * dx) / length));
          if (key.startsWith(grid.width + ",")) continue;
          expect(reached.has(key), key).toBe(true);
        }
      }
    }
  }
  for (let i = 0; i <= 200; i++) {
    const { x, y } = truckPoseAt(TRUCK_ROUTES.city, 8 + TRUCK_DRIVE_HOURS * i / 200, 8, 12)!.at;
    if (x < info.width) expect(reached.has(keyAt(x, y)), `${x},${y}`).toBe(true);
  }
});

it("uses different facade art for each building and only one bakery", async () => {
  const dir = "public/stackacres-td/areas/city";
  const { frames } = JSON.parse(readFileSync(dir + "/props.json", "utf8"));
  const sheet = sharp(dir + "/props.png");
  const buildings = city.props.filter(p => p.tag && p.h >= 8 * tile);
  const seen = new Map<string, string>();
  for (const p of buildings) {
    const { x, y, w, h } = frames[p.frame].frame;
    const pixels = await sheet.clone().extract({ left: x, top: y, width: w, height: h }).raw().toBuffer();
    const key = pixels.toString("base64");
    expect(seen.get(key), p.tag).toBeUndefined();
    seen.set(key, p.tag!);
  }
  expect(buildings.filter(p => p.tag?.startsWith("bake")).map(p => p.tag)).toEqual(["bakery"]);
});

it("keeps civic upgrade props beside the buildings they restore", () => {
  const fronts = city.props.filter(p => p.tag === "policestation" || p.tag === "firestation");
  const safety = city.props.filter(p => p.revival?.institution === "safety");
  expect(safety.length).toBeGreaterThan(0);
  for (const p of safety) {
    expect(fronts.some(f => Math.abs(p.x - f.x) <= f.w / 2 && Math.abs(p.y - f.y) <= tile), p.frame).toBe(true);
  }
});

it("keeps the hotel terrace clear and daily stops within a short walk of arrival", () => {
  const inn = city.props.find(p => p.tag === "inn")!;
  for (const stall of city.props.filter(p => p.tag?.startsWith("stall:"))) {
    expect(stall.y - stall.ay - inn.y).toBeGreaterThanOrEqual(8 * tile);
  }
  for (let dx = -3; dx < 3; dx++) {
    for (let dy = 0; dy < 6; dy++) {
      expect(footClear(grid, centre(inn.x / tile + dx, inn.y / tile + dy))).toBe(true);
    }
  }
  const { grocery, bakery, restaurant, postoffice, gym } = city.arrivals;
  for (const point of Object.values(city.arrivals)) {
    const path = [city.spawn, ...pathFromSpawn(city.spawn, point)];
    const distance = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.y - path[i].y), 0);
    const limit = [grocery, bakery, restaurant, postoffice, gym].includes(point) ? 45 : 72;
    expect(distance).toBeLessThan(limit * tile);
  }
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

// Check every destination from the same spawn. Split the map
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
  expect(buildings).toHaveLength(17 + CITY_HOMES.length);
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
  for (const [tag, x, y] of [["inn", 896, 346], ["gym", 1600, 992], ["grocery", 1568, 624]] as const) {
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
    const resident = house.tag!.slice(5);
    if (resident !== "manager") {
      expect(NPC_STATIONS[resident + "-home"].spots[0], resident).toMatchObject({
        x: step.x, y: door.y + door.h + 24, indoors: true,
      });
    }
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
  const shops = anims.filter(a => a.door === "mall" || a.door === "bakery");
  expect(shops.map(a => a.door).sort()).toEqual(["bakery", "mall", "mall"]);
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

it("keeps drifting fish and boats in the river at both ends of their motion", async () => {
  const dir = "public/stackacres-td/areas/city";
  const { data, info } = await sharp(dir + "/water.png").extractChannel("red").raw().toBuffer({ resolveWithObject: true });
  type Loop = { x: number; y: number; ax: number; ay: number; drift?: { x: number; y: number } };
  const { anims }: { anims: Loop[] } = JSON.parse(readFileSync(dir + "/anims.json", "utf8"));
  const loops = anims.filter(a => a.drift);
  expect(loops.length).toBeGreaterThan(0);
  for (const { x, y, ay, drift } of loops) {
    for (let i = 0; i < 64; i++) {
      const angle = Math.PI * i / 32;
      const px = Math.round(x + Math.sin(angle) * drift!.x);
      const py = Math.round(y - ay / 2 + Math.sin(2 * angle) * drift!.y);
      expect(data[py * info.width + px], px + "," + py).toBe(255);
    }
  }
});
