import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The Deep Woods, the hunting map beyond the Homestead's north trail
 * (public/stackacres-td/areas/thicket/area.json).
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
  h: number;
  blocks: [number, number][];
  tag?: string;
  flat?: boolean;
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

describe("the north trail", () => {
  it("leads from the Homestead's north edge through the trees", () => {
    const trail = homestead.exits.filter((exit) => exit.to === "thicket");
    expect(trail).toHaveLength(1);
    // The way in is the trail through the trees at the top edge.
    expect(trail[0].x).toBeLessThanOrEqual(1008);
    expect(trail[0].x + trail[0].w).toBeGreaterThanOrEqual(962);
    expect(trail[0].y).toBeLessThanOrEqual(40);
  });

  it("puts the trail exit on ground the farmer can stand on", () => {
    const trail = homestead.exits.find((exit) => exit.to === "thicket")!;
    const blocked = new Set(homestead.blocked.map(([x, y]) => `${x},${y}`));
    const row = Math.floor((trail.y + trail.h - 1) / homestead.tile);
    const standable = [];
    for (let x = Math.floor(trail.x / homestead.tile); x <= Math.floor((trail.x + trail.w - 1) / homestead.tile); x += 1) {
      if (!blocked.has(`${x},${row}`)) standable.push(x);
    }
    expect(standable.length).toBeGreaterThan(0);
  });

  it("lands the farmer in the woods on open ground", () => {
    const trail = homestead.exits.find((exit) => exit.to === "thicket")!;
    expect(blockedTiles(woods).has(tileOf(woods, trail.spawn.x, trail.spawn.y))).toBe(false);
    expect(woods.spawn).toEqual(trail.spawn);
  });
});

describe("the way back", () => {
  it("has one exit, to the Homestead, along the bottom edge", () => {
    expect(woods.exits).toHaveLength(1);
    expect(woods.exits[0].to).toBe("homestead");
    expect(woods.exits[0].y + woods.exits[0].h).toBe(woods.height * woods.tile);
  });

  it("sets the farmer down on open Homestead ground below the north trail", () => {
    const back = woods.exits[0].spawn;
    const blocked = new Set(homestead.blocked.map(([x, y]) => `${x},${y}`));
    expect(blocked.has(tileOf(homestead, back.x, back.y))).toBe(false);
    const trail = homestead.exits.find((exit) => exit.to === "thicket")!;
    expect(Math.abs(back.x - (trail.x + trail.w / 2))).toBeLessThanOrEqual(2 * homestead.tile);
    expect(back.y).toBeGreaterThan(trail.y);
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

describe("what marks the clearings", () => {
  const inside = (zone: AreaZone, prop: AreaProp) =>
    prop.x >= zone.x && prop.x <= zone.x + zone.w && prop.y >= zone.y && prop.y <= zone.y + zone.h;

  it("lays a patch of trodden earth in the middle of every clearing", () => {
    for (const zone of woods.zones) {
      const patches = woods.props.filter((prop) => /^tw\d_0$/.test(prop.frame) && inside(zone, prop));
      expect(patches, JSON.stringify(zone)).toHaveLength(1);
      expect(Math.abs(patches[0].x - (zone.x + zone.w / 2))).toBeLessThanOrEqual(2);
    }
  });

  it("leads a trail of prints across each patch, from the south where the farmer comes in", () => {
    for (const zone of woods.zones) {
      const prints = woods.props.filter((prop) => /^t[hbp]0_0$/.test(prop.frame) && inside(zone, prop));
      expect(prints.length, JSON.stringify(zone)).toBeGreaterThanOrEqual(4);
    }
  });

  it("lies flat and never shuts a path", () => {
    const marks = woods.props.filter((prop) => /^t(w\d|[hbp]0)_0$/.test(prop.frame));
    expect(marks.length).toBeGreaterThan(0);
    for (const prop of marks) {
      expect(prop.flat, prop.frame).toBe(true);
      expect(prop.blocks, prop.frame).toEqual([]);
    }
  });
});

describe("the trail sign", () => {
  const signs = homestead.props.filter((prop) => prop.tag === "trail");
  const trail = homestead.exits.find((exit) => exit.to === "thicket")!;

  it("is a visible directional marker beside the trail", () => {
    expect(signs).toHaveLength(1);
    const board = homestead.props.find((prop) => prop.tag === "signpost")!;
    expect(signs[0].frame).not.toBe(board.frame);
    expect(signs[0].h).toBeGreaterThanOrEqual(24);
    expect(Math.abs(signs[0].x - (trail.x + trail.w / 2))).toBeLessThanOrEqual(4 * homestead.tile);
    expect(Math.abs(signs[0].y - (trail.y + trail.h / 2))).toBeLessThanOrEqual(4 * homestead.tile);
  });

  it("keeps clear of the trail and where the farmer comes out", () => {
    const [sx, sy] = signs[0].blocks[0];
    const inTrail = (x: number, y: number) =>
      x >= trail.x && x < trail.x + trail.w && y >= trail.y && y < trail.y + trail.h;
    expect(inTrail(sx * homestead.tile, sy * homestead.tile)).toBe(false);
    expect(tileOf(homestead, woods.exits[0].spawn.x, woods.exits[0].spawn.y)).not.toBe(`${sx},${sy}`);
  });

  it("takes one open tile and leaves the trail walkable from the Homestead's spawn", () => {
    expect(signs[0].blocks).toHaveLength(1);
    const [sx, sy] = signs[0].blocks[0];
    const others = new Set(homestead.blocked.map(([x, y]) => `${x},${y}`));
    for (const prop of homestead.props) if (prop !== signs[0]) for (const [x, y] of prop.blocks) others.add(`${x},${y}`);
    expect(others.has(`${sx},${sy}`)).toBe(false);
    const seen = reachable(homestead, homestead.spawn);
    expect(seen.has(tileOf(homestead, trail.x + trail.w / 2, trail.y + trail.h - 1))).toBe(true);
  });
});
