import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The Deep Woods, the hunting map behind the cave in the Homestead's northeast hill
 * (art/stackacres-td/areas/rig/thicket_compose.py).
 */

interface AreaExit {
  to: string;
  x: number;
  y: number;
  w: number;
  h: number;
  spawn: { x: number; y: number };
}

interface AreaProp {
  frame: string;
  x: number;
  y: number;
  blocks: [number, number][];
  tag?: string;
}

interface AreaZone {
  tag: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface AreaJson {
  width: number;
  height: number;
  tile: number;
  spawn: { x: number; y: number };
  props: AreaProp[];
  npcs: unknown[];
  blocked: [number, number][];
  zones: AreaZone[];
  exits: AreaExit[];
}

function readArea(name: string): AreaJson {
  return JSON.parse(readFileSync(`public/stackacres-td/areas/${name}/area.json`, "utf8")) as AreaJson;
}

const homestead = readArea("homestead");
const woods = readArea("thicket");
const atlas = JSON.parse(readFileSync("public/stackacres-td/areas/thicket/props.json", "utf8")) as {
  frames: Record<string, unknown>;
};

function blockedTiles(area: AreaJson): Set<string> {
  const tiles = new Set<string>(area.blocked.map(([x, y]) => `${x},${y}`));
  for (const prop of area.props) for (const [x, y] of prop.blocks) tiles.add(`${x},${y}`);
  return tiles;
}

/** Every tile reachable on foot from `from`, four ways. */
function reachable(area: AreaJson, from: { x: number; y: number }): Set<string> {
  const blocked = blockedTiles(area);
  const start = `${Math.floor(from.x / area.tile)},${Math.floor(from.y / area.tile)}`;
  const seen = new Set<string>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const [x, y] = queue.shift()!.split(",").map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= area.width || ny >= area.height) continue;
      if (blocked.has(key) || seen.has(key)) continue;
      seen.add(key);
      queue.push(key);
    }
  }
  return seen;
}

const tileOf = (area: AreaJson, x: number, y: number) => `${Math.floor(x / area.tile)},${Math.floor(y / area.tile)}`;

describe("the cave", () => {
  it("leads from the Homestead's northeast hill, in front of the cave mouth", () => {
    const cave = homestead.exits.filter((exit) => exit.to === "thicket");
    expect(cave).toHaveLength(1);
    // The mouth is at about x 962 to 987, y 132 to 157, in the cliff face.
    expect(cave[0].x).toBeLessThanOrEqual(987);
    expect(cave[0].x + cave[0].w).toBeGreaterThanOrEqual(962);
    expect(cave[0].y).toBeGreaterThanOrEqual(150);
  });

  it("puts the cave exit on ground the farmer can stand on", () => {
    const cave = homestead.exits.find((exit) => exit.to === "thicket")!;
    const blocked = new Set(homestead.blocked.map(([x, y]) => `${x},${y}`));
    const row = Math.floor((cave.y + cave.h - 1) / homestead.tile);
    const standable = [];
    for (let x = Math.floor(cave.x / homestead.tile); x <= Math.floor((cave.x + cave.w - 1) / homestead.tile); x += 1) {
      if (!blocked.has(`${x},${row}`)) standable.push(x);
    }
    expect(standable.length).toBeGreaterThan(0);
  });

  it("lands the farmer in the woods on open ground", () => {
    const cave = homestead.exits.find((exit) => exit.to === "thicket")!;
    expect(blockedTiles(woods).has(tileOf(woods, cave.spawn.x, cave.spawn.y))).toBe(false);
    expect(woods.spawn).toEqual(cave.spawn);
  });
});

describe("the way back", () => {
  it("has one exit, to the Homestead, along the bottom edge", () => {
    expect(woods.exits).toHaveLength(1);
    expect(woods.exits[0].to).toBe("homestead");
    expect(woods.exits[0].y + woods.exits[0].h).toBe(woods.height * woods.tile);
  });

  it("sets the farmer down on open Homestead ground in front of the cave", () => {
    const back = woods.exits[0].spawn;
    const blocked = new Set(homestead.blocked.map(([x, y]) => `${x},${y}`));
    expect(blocked.has(tileOf(homestead, back.x, back.y))).toBe(false);
    const cave = homestead.exits.find((exit) => exit.to === "thicket")!;
    expect(Math.abs(back.x - (cave.x + cave.w / 2))).toBeLessThanOrEqual(2 * homestead.tile);
    expect(back.y).toBeGreaterThan(cave.y);
  });
});

describe("the Deep Woods", () => {
  it("is 40 by 30 tiles, with no buildings and nobody standing in it", () => {
    expect([woods.width, woods.height, woods.tile]).toEqual([40, 30, 16]);
    expect(woods.npcs).toEqual([]);
  });

  it("has several clearings to hunt in, each a tappable thicket", () => {
    const thickets = woods.zones.filter((zone) => zone.tag === "thicket");
    expect(thickets.length).toBeGreaterThanOrEqual(3);
    expect(woods.zones.every((zone) => zone.tag === "thicket")).toBe(true);
  });

  it("can be walked from the way in to the middle of every clearing and back to the gate", () => {
    const seen = reachable(woods, woods.spawn);
    for (const zone of woods.zones) {
      expect(seen.has(tileOf(woods, zone.x + zone.w / 2, zone.y + zone.h / 2)), JSON.stringify(zone)).toBe(true);
    }
    const gate = woods.exits[0];
    expect(seen.has(tileOf(woods, gate.x + gate.w / 2, gate.y + 4))).toBe(true);
  });

  it("keeps trees out of the clearings", () => {
    const blocked = blockedTiles(woods);
    for (const zone of woods.zones) {
      for (let x = zone.x; x < zone.x + zone.w; x += woods.tile) {
        for (let y = zone.y; y < zone.y + zone.h; y += woods.tile) {
          expect(blocked.has(tileOf(woods, x, y)), `${x},${y}`).toBe(false);
        }
      }
    }
  });

  it("draws every prop from its own sheet, and tags none of them for work", () => {
    for (const prop of woods.props) {
      expect(atlas.frames[prop.frame], prop.frame).toBeDefined();
      expect(prop.tag, prop.frame).toBeUndefined();
    }
  });

  it("keeps every footprint inside the map", () => {
    for (const prop of woods.props) {
      for (const [x, y] of prop.blocks) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThan(woods.width);
        expect(y).toBeLessThan(woods.height);
      }
    }
  });
});
