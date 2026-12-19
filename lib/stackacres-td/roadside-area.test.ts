import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findPath } from "./movement";
import { areaMapOf, areaRoute, type AreaSpecForRoutines } from "./npc-routine";

/**
 * The Country Road (art/stackacres-td/limezu/roadside.py): the short walk between the Homestead and the City.
 * It has to be crossable end to end, short enough not to be a chore, and keep the bus stop's shelter slot bare.
 */

interface AreaJson extends AreaSpecForRoutines {
  tile: number;
  zones: { tag: string; x: number; y: number; w: number; h: number }[];
  props: { x: number; y: number; ax: number; ay: number; w: number; h: number; blocks?: [number, number][] }[];
}
const read = (name: string) => JSON.parse(readFileSync(`public/stackacres-td/areas/${name}/area.json`, "utf8")) as AreaJson;

const road = read("roadside");
const WALK_SPEED = 72; // scene.ts: px per second

describe("the Country Road", () => {
  const map = areaMapOf(road);
  const west = road.exits.find((e) => e.to === "city")!;
  const east = road.exits.find((e) => e.to === "homestead")!;
  const centre = (e: { x: number; y: number; w: number; h: number }) => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 });

  it("can be walked from gate to gate", () => {
    const path = findPath(map.grid, centre(east), centre(west));
    expect(path.at(-1)).toEqual(centre(west));
  });

  it("takes between five and ten seconds to cross", () => {
    const path = [centre(east), ...findPath(map.grid, centre(east), centre(west))];
    let length = 0;
    for (let i = 1; i < path.length; i++) length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    const seconds = length / WALK_SPEED;
    expect(seconds).toBeGreaterThanOrEqual(5);
    expect(seconds).toBeLessThanOrEqual(10);
  });

  it("is the only way between the Homestead and the City", () => {
    const areas = { homestead: areaMapOf(read("homestead")), roadside: map, city: areaMapOf(read("city")) };
    expect(areaRoute(areas, "homestead", "city")?.map((e) => e.to)).toEqual(["roadside", "city"]);
    expect(areaRoute(areas, "city", "homestead")?.map((e) => e.to)).toEqual(["roadside", "homestead"]);
  });

  it("keeps room for a bus shelter beside the road", () => {
    const slot = road.zones.find((z) => z.tag === "bus-stop");
    expect(slot, "a bus-stop zone").toBeDefined();
    const blocked = new Set(road.blocked.map(([x, y]) => `${x},${y}`));
    for (const prop of road.props) for (const [x, y] of prop.blocks ?? []) blocked.add(`${x},${y}`);
    for (let ty = Math.floor(slot!.y / 16); ty < Math.ceil((slot!.y + slot!.h) / 16); ty++) {
      for (let tx = Math.floor(slot!.x / 16); tx < Math.ceil((slot!.x + slot!.w) / 16); tx++) {
        expect(blocked.has(`${tx},${ty}`), `slot tile ${tx},${ty}`).toBe(false);
      }
    }
    // Nothing is drawn over it either: no prop's picture covers the slot's middle.
    const mx = slot!.x + slot!.w / 2;
    const my = slot!.y + slot!.h / 2;
    const covering = road.props.filter((p) => mx >= p.x - p.ax && mx < p.x - p.ax + p.w && my >= p.y - p.ay && my < p.y - p.ay + p.h);
    expect(covering).toEqual([]);
  });
});
