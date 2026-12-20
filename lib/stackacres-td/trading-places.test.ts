import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findPath } from "./movement";
import { areaMapOf, type AreaSpecForRoutines } from "./npc-routine";
import { nameOfTag } from "./landmark-names";
import { TOWN_BUYERS } from "@/lib/stackacres/town-buyers";

/** The three places the farm sells at (art/stackacres-td/limezu/places.py + interiors.py): a door on the City, a room, and a counter to tap. */

interface Rect { x: number; y: number; w: number; h: number }
interface AreaJson extends AreaSpecForRoutines {
  indoor: boolean;
  props: { x: number; y: number; tag?: string; blocks?: [number, number][] }[];
  exits: (Rect & { to: string; spawn: { x: number; y: number } })[];
  spawn: { x: number; y: number };
}
const read = (name: string) => JSON.parse(readFileSync(`public/stackacres-td/areas/${name}/area.json`, "utf8")) as AreaJson;
const centre = (e: Rect) => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 });

const PLACES = [
  { room: "elevator", counter: "elevator-counter", buyer: "grain-elevator" },
  { room: "generalstore", counter: "generalstore-counter", buyer: "general-store" },
  { room: "salebarn", counter: "salebarn-counter", buyer: "sale-barn" },
] as const;

const city = read("city");
const cityMap = areaMapOf(city);

describe.each(PLACES)("the $room", ({ room, counter, buyer }) => {
  const inside = read(room);
  const map = areaMapOf(inside);
  const door = city.exits.find((e) => e.to === room);
  const back = inside.exits.find((e) => e.to === "city");

  it("has a street door the farmer can walk up to, and a way back out", () => {
    expect(door).toBeDefined();
    expect(back).toBeDefined();
    expect(findPath(cityMap.grid, city.spawn, centre(door!)).at(-1)).toEqual(centre(door!));
    expect(findPath(map.grid, door!.spawn, centre(back!)).at(-1)).toEqual(centre(back!));
    expect(back!.spawn.y).toBeGreaterThan(door!.y + door!.h);
  });

  it("is indoors, with its buyer's counter named and tappable", () => {
    expect(inside.indoor).toBe(true);
    const prop = inside.props.find((p) => p.tag === counter);
    expect(prop).toBeDefined();
    expect(nameOfTag(counter)).not.toBeNull();
    // somebody can stand in front of the counter
    const front = { x: prop!.x, y: prop!.y + 20 };
    expect(findPath(map.grid, door!.spawn, front).length).toBeGreaterThan(0);
  });

  it("is where its buyer buys, not a person", () => {
    expect(TOWN_BUYERS[buyer].place).toBeTruthy();
    expect(city.props.some((p) => p.tag === room)).toBe(true);
  });
});
