import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findPath } from "./movement";
import { areaMapOf, type AreaSpecForRoutines } from "./npc-routine";
import { nameOfTag } from "./landmark-names";

/**
 * The City's civic block (art/stackacres-td/limezu/civic.py): the Gym, the Police and Fire Stations along the road in
 * from the Country Road, the Post Office's door, and the two rooms (Gym, Post Office) they lead into.
 */

interface Rect { x: number; y: number; w: number; h: number }
interface AreaJson extends AreaSpecForRoutines {
  tile: number;
  width: number;
  indoor: boolean;
  height: number;
  zones: (Rect & { tag: string })[];
  npcs: { name: string; x: number; y: number }[];
  props: { x: number; y: number; ax: number; ay: number; w: number; h: number; tag?: string; blocks?: [number, number][] }[];
  exits: (Rect & { to: string; spawn: { x: number; y: number } })[];
  spawn: { x: number; y: number };
}
const read = (name: string) => JSON.parse(readFileSync(`public/stackacres-td/areas/${name}/area.json`, "utf8")) as AreaJson;
const centre = (e: Rect) => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 });

const city = read("city");
const cityMap = areaMapOf(city);
const standable = (map: ReturnType<typeof areaMapOf>, at: { x: number; y: number }) => {
  const { tile, width, height, blocked } = map.grid;
  const col = Math.floor(at.x / tile);
  const row = Math.floor(at.y / tile);
  return col >= 0 && row >= 0 && col < width && row < height && !blocked.has(`${col},${row}`);
};

describe("the City's east road", () => {
  const gate = city.exits.find((e) => e.to === "roadside")!;

  it("reaches the east gate from the old town", () => {
    // the gate itself sits in the edge ring: the farmer is let through once he is within reach of it
    const inside = { x: gate.x - 24, y: gate.y + gate.h / 2 };
    const path = findPath(cityMap.grid, city.spawn, inside);
    expect(path.at(-1)).toEqual(inside);
    // and from the Market's door on the old plaza, so the new road joins the whole town
    const market = city.exits.find((e) => e.to === "grocery")!;
    const fromMarket = findPath(cityMap.grid, centre(market), inside);
    expect(fromMarket.at(-1)).toEqual(inside);
  });

  it("is a wider City, whose gate to the road stays on the east edge", () => {
    expect(city.width).toBeGreaterThan(68);
    expect(gate.x + gate.w).toBe(city.width * city.tile);
  });

  it("names the new buildings", () => {
    for (const tag of ["gym", "postoffice", "firestation", "policestation"]) {
      expect(city.props.some((p) => p.tag === tag), `a ${tag} prop`).toBe(true);
      expect(nameOfTag(tag), `a name for ${tag}`).not.toBeNull();
    }
  });

  it("keeps a plot clear for a future station or boat landing", () => {
    const slot = city.zones.find((z) => z.tag === "transit-slot");
    expect(slot, "a transit-slot zone").toBeDefined();
    const blocked = new Set(city.blocked.map(([x, y]) => `${x},${y}`));
    for (const prop of city.props) for (const [x, y] of prop.blocks ?? []) blocked.add(`${x},${y}`);
    for (let ty = Math.floor(slot!.y / 16); ty < Math.ceil((slot!.y + slot!.h) / 16); ty++) {
      for (let tx = Math.floor(slot!.x / 16); tx < Math.ceil((slot!.x + slot!.w) / 16); tx++) {
        expect(blocked.has(`${tx},${ty}`), `slot tile ${tx},${ty}`).toBe(false);
      }
    }
    const covering = city.props.filter((p) => p.x >= slot!.x && p.x < slot!.x + slot!.w && p.y >= slot!.y && p.y < slot!.y + slot!.h + 16);
    expect(covering).toEqual([]);
  });

  it("has no static fire truck on the road itself", () => {
    // the engine is part of the station's own picture, nosed out of its bay: nothing is drawn across the street rows
    const road = { top: 23 * 16, bottom: 27 * 16 };
    const over = city.props.filter((p) => p.tag === "firestation" && p.y > road.top);
    expect(over).toEqual([]);
  });
});

for (const room of ["gym", "postoffice"] as const) {
  describe(`the ${room}`, () => {
    const inside = read(room);
    const insideMap = areaMapOf(inside);
    const door = city.exits.find((e) => e.to === room)!;
    const back = inside.exits.find((e) => e.to === "city")!;

    it("is entered from a doorstep the farmer can stand on", () => {
      expect(door, `a City exit to the ${room}`).toBeDefined();
      expect(standable(cityMap, centre(door))).toBe(true);
      expect(findPath(cityMap.grid, city.spawn, centre(door)).length).toBeGreaterThan(0);
    });

    it("lands the farmer on open floor, and lets him back out onto the street", () => {
      expect(door.spawn).toEqual(expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }));
      expect(standable(insideMap, door.spawn)).toBe(true);
      const path = findPath(insideMap.grid, door.spawn, centre(back));
      expect(path.at(-1)).toEqual(centre(back));
      expect(standable(cityMap, back.spawn)).toBe(true);
      expect(back.spawn.y).toBeGreaterThan(door.y + door.h);
    });

    it("is marked indoors", () => {
      expect(inside.indoor).toBe(true);
    });
  });
}

describe("the gym's rest corner", () => {
  const gym = read("gym");
  const map = areaMapOf(gym);
  it("can be walked to from the door", () => {
    const rest = gym.zones.find((z) => z.tag === "gym-rest");
    expect(rest).toBeDefined();
    const door = city.exits.find((e) => e.to === "gym")!;
    const path = findPath(map.grid, door.spawn, centre(rest!));
    expect(path.at(-1)).toEqual(centre(rest!));
  });
});

describe("the post office", () => {
  const office = read("postoffice");
  const map = areaMapOf(office);
  it("has the postman behind a counter the customers can't walk round", () => {
    const postman = office.npcs.find((n) => n.name === "postman");
    expect(postman).toBeDefined();
    const door = city.exits.find((e) => e.to === "postoffice")!;
    // nothing on the customers' side can reach his side
    const reach = findPath(map.grid, door.spawn, postman!);
    const end = reach.at(-1);
    const stands = !end || Math.hypot(end.x - postman!.x, end.y - postman!.y) > 24;
    expect(stands).toBe(true);
  });

  it("has a counter to tap", () => {
    expect(office.props.some((p) => p.tag === "postoffice-counter")).toBe(true);
    expect(nameOfTag("postoffice-counter")).not.toBeNull();
  });
});
