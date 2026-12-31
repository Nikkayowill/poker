import { describe, expect, it } from "vitest";
import home from "../../public/stackacres-td/areas/homestead/area.json";
import city from "../../public/stackacres-td/areas/city/area.json";
import empire from "../../public/stackacres-td/areas/empire/area.json";
import { cropFieldObstacleKeys } from "../stackacres/crop-field-obstacles";
import { farFieldObstacleKeys } from "../stackacres/far-field-obstacles";
import { WATER_TOOLS } from "../stackacres/toolbelt";
import { castFrame, castLane, castOptions, castToward, clearLanding, directions, fishingWater, landingAt } from "./cast-water";
import { CITY_BANKS } from "./city-fishing";
import { HOMESTEAD_DOCK, HOMESTEAD_DOCK_END } from "./field";
import { CAST_SIDES, castAnims, clearOfBoats } from "./fishing-cast";
import { findPath, footClear, tileKey } from "./movement";

const lake = fishingWater("homestead", home.tile, home.ambient.pond);
const sea = fishingWater("city", city.tile, city.ambient.pond);
const river = fishingWater("empire", empire.tile, empire.ambient.pond);

describe("off-dock banks", () => {
  // One dry tile beside each stretch separated by land or a bridge, with
  // the props and clearable obstacles of a fresh farm still in place.
  it.each([
    ["homestead", 28, 9, "up"],
    ["homestead", 96, 19, "right"],
    ["homestead", 95, 45, "right"],
    ["homestead", 52, 47, "up"],
    ["city", 35, 11, "down"],
    ["city", 45, 31, "left"],
    ["city", 38, 56, "right"],
    ["city", 33, 80, "right"],
    ["city", 56, 103, "left"],
    ["empire", 39, 8, "right"],
    ["empire", 43, 23, "left"],
    ["empire", 20, 52, "left"],
  ] as const)("reaches %s tile %i,%i and casts %s with both tools", (area, tx, ty, side) => {
    const map = { homestead: home, city, empire }[area];
    const water = { homestead: lake, city: sea, empire: river }[area];
    const blocked = new Set(map.blocked.map(([x, y]) => tileKey(x, y)));
    for (const prop of map.props) for (const [x, y] of prop.blocks) blocked.add(tileKey(x, y));
    if (area === "homestead") for (const key of cropFieldObstacleKeys(new Set())) blocked.add(key);
    if (area === "empire") for (const key of farFieldObstacleKeys(new Set())) blocked.add(key);
    const grid = { width: map.width, height: map.height, tile: map.tile, blocked };
    const at = { x: (tx + 0.5) * map.tile, y: (ty + 0.5) * map.tile };
    expect(footClear(grid, at)).toBe(true);
    expect(findPath(grid, map.spawn, at).at(-1)).toEqual(at);
    expect(map.ambient.pond).not.toContainEqual([tx, ty]);
    const options = castOptions(water, at, "up", null);
    for (const gear of WATER_TOOLS) {
      expect(directions(options, gear)).toContain(side);
      const lane = options[side]![gear];
      expect(lane.every(({ spot }) => clearLanding(water, spot, gear))).toBe(true);
      expect(landingAt(lane, 1)!.reach).toBeGreaterThan(landingAt(lane, 0)!.reach);
    }
  });

  it("excludes every plank in Far Field, including both bridges and its lake pier", () => {
    const blocked = new Set(empire.blocked.map(([x, y]) => tileKey(x, y)));
    const pond = empire.ambient.pond.map(([x, y]) => tileKey(x, y));
    expect(river.tiles).toEqual(new Set(pond.filter(key => blocked.has(key))));
    expect(river.tiles.size).toBe(412);
    for (const [tx, ty] of [[38, 19], [38, 29], [10, 49]]) {
      expect(pond).toContain(tileKey(tx, ty));
      expect(clearLanding(river, { x: tx * 16 + 8, y: ty * 16 + 8 }, "rod")).toBe(false);
    }
  });

  it("counts unique edge-connected tiles and keeps narrow creeks usable with a rod", () => {
    const creek = Array.from({ length: 16 }, (_, i) => [2 + i % 2, Math.floor(i / 2)]);
    const decor = [[4, 8], [4, 9], [5, 9], [8, 0]];
    const water = fishingWater("other", 16, [...creek, ...decor]);
    expect(water.tiles).toEqual(new Set(creek.map(([x, y]) => tileKey(x, y))));
    const options = castOptions(water, { x: 24, y: 40 }, "up", null);
    expect(directions(options, "rod")).toEqual(["right"]);
    expect(directions(options, "net")).toEqual([]);
    expect(castOptions(water, { x: 8, y: 40 }, "right", null)).toEqual({});
    expect(castOptions(water, { x: 40, y: 40 }, "right", null)).toEqual({});
    const puddle = fishingWater("other", 16, [...creek.slice(1), creek[1], ...decor]);
    expect(puddle.tiles.size).toBe(0);
    expect(castOptions(puddle, { x: 24, y: 40 }, "right", null)).toEqual({});
  });

  it.each(WATER_TOOLS)("keeps the %s off all three moored boats", gear => {
    expect(clearLanding(lake, { x: 350, y: 90 }, gear)).toBe(false);
    expect(clearLanding(sea, { x: 736, y: 920 }, gear)).toBe(false);
    expect(clearLanding(sea, { x: 880, y: 952 }, gear)).toBe(false);
  });
});

describe("casting on the shipped maps", () => {
  it("removes the full painted dock from water, including tiles marked as pond", () => {
    const dock = home.props.find((prop) => prop.tag === "dock")!;
    expect(HOMESTEAD_DOCK).toEqual({ x: dock.x - dock.ax, y: dock.y - dock.ay, width: dock.w, height: dock.h });
    expect(home.ambient.pond).toContainEqual([24, 5]);
    for (let y = 5; y < 12; y++) {
      for (const x of [24, 25]) expect(lake.tiles.has(tileKey(x, y))).toBe(false);
    }
    expect(clearLanding(lake, { x: 420, y: 92 }, "net")).toBe(false);
    expect(clearLanding(lake, { x: 400, y: 80 }, "rod")).toBe(false);
    expect(clearLanding(lake, { x: 400, y: 69 }, "net")).toBe(false);
  });

  it.each(WATER_TOOLS)("defaults to a north-facing %s from the dock and uses the entire power range", (gear) => {
    for (const at of [HOMESTEAD_DOCK_END, { x: 400, y: 120 }]) {
      const options = castOptions(lake, at, "left", null);
      expect(directions(options, gear)[0]).toBe("up");
      const lane = options.up![gear];
      const spots = Array.from({ length: 101 }, (_, i) => landingAt(lane, i / 100)!.spot);
      expect(spots[0].y - spots[100].y).toBeGreaterThan(35);
      expect(spots.every((p, i) => p.x === at.x && p.y < 80 && p.y <= (spots[i - 1]?.y ?? at.y))).toBe(true);
      expect(spots.every((p) => clearLanding(lake, p, gear))).toBe(true);
      for (const [height, panel] of [[320, 152], [390, 158], [568, 265], [844, 265]]) {
        const frame = castFrame(at.y, lane, height * 2, height, panel, 8);
        const screen = (y: number) => (y - frame.y) * frame.zoom / 2 + height / 2;
        expect(screen(spots[100].y)).toBeGreaterThan(50);
        expect(screen(at.y)).toBeLessThan(height - panel);
      }
    }
  });

  it.each(WATER_TOOLS)("aims the %s by pressing water and ignores planks and unavailable bearings", (gear) => {
    const from = { x: 400, y: 92 };
    const options = castOptions(lake, from, "up", null);
    const sides = directions(options, gear);
    expect(sides).toEqual(expect.arrayContaining(["up", "left", "right"]));
    for (const side of sides) {
      const water = landingAt(options[side]![gear], 1)!.spot;
      expect(castToward(lake, from, water, sides)).toBe(side);
      expect(castToward(lake, from, water, sides.filter(s => s !== side))).toBeNull();
    }
    expect(castToward(lake, from, { x: 390, y: 92 }, sides)).toBeNull();
    expect(castToward(lake, from, { x: 400, y: 32 }, ["up"])).toBeNull();
  });

  it("has distinct north-facing throw, wait, fight and reel frames", () => {
    const animations = castAnims();
    for (const phase of ["cast", "nibble", "tension", "reel"]) {
      const frames = animations.find((a) => a.key === phase + "_up")!.frames;
      expect(frames.length).toBeGreaterThan(1);
      expect(frames).not.toEqual(animations.find((a) => a.key === phase + "_left")!.frames);
    }
  });

  it("keeps the entire landing footprint off planks and banks from the shoreline around the dock", () => {
    const pond = new Set(home.ambient.pond.map(([x, y]) => tileKey(x, y)));
    let tested = 0;
    for (let y = 80; y <= 200; y += 8) {
      for (let x = 304; x <= 496; x += 8) {
        if (lake.tiles.has(tileKey(Math.floor(x / 16), Math.floor(y / 16)))) continue;
        const options = castOptions(lake, { x, y }, "up", null);
        for (const side of CAST_SIDES) {
          for (const gear of WATER_TOOLS) {
            const w = gear === "net" ? 19 : 3;
            const top = gear === "net" ? 14 : 8;
            const bottom = gear === "net" ? 16 : 7;
            for (const { spot } of options[side]?.[gear] ?? []) {
              tested++;
              if (!clearOfBoats("homestead", spot, w, top, bottom)) throw Error("boat overlap");
              for (let tx = Math.floor((spot.x - w) / 16); tx <= Math.floor((spot.x + w) / 16); tx++) {
                for (let ty = Math.floor((spot.y - top) / 16); ty <= Math.floor((spot.y + bottom) / 16); ty++) {
                  if (!pond.has(tileKey(tx, ty)) || (tx >= 24 && tx <= 25 && ty >= 5 && ty <= 11)) {
                    throw Error(`${gear} from ${x},${y} landed on blocked tile ${tx},${ty}`);
                  }
                }
              }
            }
          }
        }
      }
    }
    expect(tested).toBeGreaterThan(1000);
  });

  it("gives both tools legal throws from each City pier and never substitutes dry ground", () => {
    for (const bank of CITY_BANKS) {
      const options = castOptions(sea, bank.anchor, "up", bank);
      for (const gear of WATER_TOOLS) {
        const lane = options[bank.side]![gear];
        expect(lane.length).toBeGreaterThan(1);
        expect(lane.every(({ spot, reach }) => reach <= bank.maxReach && clearLanding(sea, spot, gear))).toBe(true);
      }
    }
    const puddle = fishingWater("homestead", 16, [[1, 1]]);
    expect(landingAt(castLane(puddle, { x: 6, y: 26 }, "right", "net"), 1)).toBeNull();
  });
});
