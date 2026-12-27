import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The City's connections (art/stackacres-td/limezu/city.py): the Homestead road and the City's road back,
 * and the grocery's front door and the shop door back out. Nothing in the scene's types says an exit's `to` names a
 * real area or that its spawn lands where the farmer can stand, so these pin both.
 */

interface AreaExit {
  to: string;
  x: number;
  y: number;
  w: number;
  h: number;
  spawn: { x: number; y: number };
}

interface AreaJson {
  width: number;
  tile: number;
  blocked: [number, number][];
  props: { frame: string; x: number; y: number; blocks: [number, number][] }[];
  npcs: { name: string; x: number; y: number }[];
  exits: AreaExit[];
}

function readArea(name: string): AreaJson {
  return JSON.parse(readFileSync(`public/stackacres-td/areas/${name}/area.json`, "utf8")) as AreaJson;
}

// Open the way the scene builds its walk grid: not a blocked square and not under any prop's footprint.
function isWalkable(area: AreaJson, worldX: number, worldY: number): boolean {
  const tx = Math.floor(worldX / area.tile);
  const ty = Math.floor(worldY / area.tile);
  const hit = ([bx, by]: [number, number]) => bx === tx && by === ty;
  return !area.blocked.some(hit) && !area.props.some((p) => p.blocks.some(hit));
}

function onlyExit(from: AreaJson, to: string): AreaExit {
  const exits = from.exits.filter((e) => e.to === to);
  expect(exits).toHaveLength(1);
  return exits[0];
}

const homestead = readArea("homestead");
const city = readArea("city");
const road = readArea("roadside");
const grocery = readArea("grocery");

describe("the road from the Homestead to the City", () => {

  it("runs Homestead, then the Country Road, then the City, and back", () => {
    expect(onlyExit(homestead, "roadside").x).toBe(0);
    expect(homestead.exits.some((e) => e.to === "city")).toBe(false);
    const east = onlyExit(road, "homestead");
    expect(east.x + east.w).toBe(road.width * road.tile);
    expect(onlyExit(road, "city").x).toBe(0);
    const back = onlyExit(city, "roadside");
    expect(back.x + back.w).toBe(city.width * city.tile);
    expect(city.exits.some((e) => e.to === "homestead")).toBe(false);
  });

  it("lands the farmer on open ground at every end", () => {
    const pairs: [AreaJson, AreaJson, string][] = [[homestead, road, "roadside"], [road, city, "city"], [city, road, "roadside"], [road, homestead, "homestead"]];
    for (const [from, into, to] of pairs) {
      const at = onlyExit(from, to).spawn;
      expect(isWalkable(into, at.x, at.y), `into ${to} at ${at.x},${at.y}`).toBe(true);
    }
  });
});

describe("the grocery's front door", () => {
  it("leads in from the City's plaza and back out onto it", () => {
    onlyExit(city, "grocery");
    onlyExit(grocery, "city");
  });

  it("lands the farmer on open ground on both sides", () => {
    const inside = onlyExit(city, "grocery").spawn;
    expect(isWalkable(grocery, inside.x, inside.y)).toBe(true);
    const outside = onlyExit(grocery, "city").spawn;
    expect(isWalkable(city, outside.x, outside.y)).toBe(true);
  });

  it("sets the farmer down on the step outside the door he went in by", () => {
    const door = onlyExit(city, "grocery");
    const out = onlyExit(grocery, "city").spawn;
    expect(out.x).toBeGreaterThanOrEqual(door.x);
    expect(out.x).toBeLessThanOrEqual(door.x + door.w);
    expect(out.y).toBeGreaterThan(door.y + door.h);
    expect(out.y - (door.y + door.h)).toBeLessThanOrEqual(2 * city.tile);
  });
});

describe("the City's townsfolk", () => {
  it("each stand on open ground", () => {
    expect(city.npcs.length).toBeGreaterThan(0);
    for (const person of city.npcs) expect(isWalkable(city, person.x, person.y), person.name).toBe(true);
  });
});

describe("the City's harbour basin", () => {
  it("is not walkable in the basin beyond the pier", () => {
    // Open water: the basin's edge and the water farther out.
    for (const [x, y] of [[720, 920], [760, 950], [840, 920], [900, 960], [1000, 930]]) expect(isWalkable(city, x, y), `${x},${y}`).toBe(false);
  });
});

describe("the approach to the square", () => {
  it("opens the full east exit and a continuous lane past the bus stop to the bakery corner", () => {
    const exit = onlyExit(city, "roadside");
    for (let y = exit.y + 8; y < exit.y + exit.h; y += city.tile) {
      expect(isWalkable(city, exit.x + 5, y)).toBe(true);
    }
    for (let x = 744; x < city.width * city.tile; x += city.tile) {
      expect(isWalkable(city, x, 392), String(x)).toBe(true);
    }
    for (let y = 392; y <= 440; y += city.tile) expect(isWalkable(city, 760, y)).toBe(true);
    for (let x = 552; x <= 760; x += city.tile) expect(isWalkable(city, x, 440)).toBe(true);
    for (let x = 8; x < road.width * road.tile; x += road.tile) {
      expect(isWalkable(road, x, 152), String(x)).toBe(true);
    }
  });

  it("leaves lamps and planters walkable and blocks the orchard trunks only", () => {
    for (const p of city.props) {
      if (["c84_0", "n3_0", "c87_0", "n5_0"].includes(p.frame)) expect(p.blocks).toEqual([]);
      if (["c44_0", "c104_0", "c147_0"].includes(p.frame)) {
        // The sale barn hides three trunks. The orchard above its roof stays solid.
        const hidden = ["1046,489", "963,534", "1024,540"].includes(`${p.x},${p.y}`);
        expect(p.blocks).toEqual(hidden ? [] : [[Math.floor(p.x / city.tile), Math.floor((p.y - 5) / city.tile)]]);
      }
    }
  });
});
