import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_GROCERY_LAYOUT, itemVariants, OWNER_SQUARES } from "@/lib/stackacres/grocery-layout";
import { tileKey, tilePath } from "./movement";

type Cell = [number, number];
interface Room {
  width: number;
  height: number;
  tile: number;
  spawn: { x: number; y: number };
  exits: { x: number; y: number; w: number; to: string }[];
  blocked: Cell[];
  props: { blocks: Cell[]; tag?: string; x: number; y: number }[];
  zones: { tag: string; x: number; y: number; w: number; h: number }[];
}

const stops = {
  lounge: ["lounge-card-table", "lounge-barkeep"],
  restaurant: ["restaurant-fridge", "restaurant-desk"],
  bakery: ["restaurant-fridge", "restaurant-desk"],
  grocery: ["desk", "seeds", "jobboard"],
  postoffice: ["postoffice-counter"],
  generalstore: ["generalstore-counter"],
  elevator: ["elevator-counter"],
  salebarn: ["salebarn-counter"],
  gym: ["gym-bag", "gym-weights", "gym-treadmill", "gym-rest"],
};

describe("Town Square interiors", () => {
  it.each(Object.entries(stops))("keeps %s services and the return door reachable", (name, tags) => {
    const file = name === "bakery" ? "restaurant/bakery" : `${name}/area`;
    const room: Room = JSON.parse(readFileSync(`public/stackacres-td/areas/${file}.json`, "utf8"));
    const { width, height, tile, spawn, props } = room;
    const blocked = new Set([...room.blocked, ...props.flatMap(p => p.blocks)].map(([x, y]) => tileKey(x, y)));
    const cell = (x: number, y: number): Cell => [Math.floor(x / tile), Math.floor(y / tile)];
    const start = cell(spawn.x, spawn.y);
    const reachable = (to: Cell) => tilePath({ width, height, tile, blocked }, start, to) !== null;
    expect(reachable(start)).toBe(true);
    const door = room.exits.find(e => e.to === "city")!;
    expect(reachable(cell(door.x + door.w / 2, door.y))).toBe(true);
    for (const tag of tags) {
      const zone = room.zones.find(z => z.tag === tag);
      if (zone && name === "gym") {
        const stations: Cell[] = [];
        for (let y = zone.y; y < zone.y + zone.h; y += tile) {
          for (let x = zone.x; x < zone.x + zone.w; x += tile) stations.push(cell(x, y));
        }
        // The bench fills its hit box. Approach it from the rest mat directly below.
        expect(stations.some(([x, y]) => reachable([x, tag === "gym-weights" ? y + 1 : y])), tag).toBe(true);
        continue;
      }
      const parts = props.filter(p => p.tag === tag);
      expect(parts.length, tag).toBeGreaterThan(0);
      if (tag === "desk" || tag === "jobboard") {
        for (const { tx, ty } of OWNER_SQUARES[tag === "desk" ? "desk" : "board"]) {
          expect(reachable([tx, ty]), tag).toBe(true);
        }
        continue;
      }
      // The seed display stacks two sprites in one continuous shelf.
      const targets = tag === "seeds" ? [parts.reduce((a, b) => a.y > b.y ? a : b)] : parts;
      for (const part of targets) {
        const cells = part.blocks.length ? part.blocks : [cell(part.x, part.y - 1)];
        expect(cells.some(([x, y]) => reachable([x, y + 1]) || reachable([x - 1, y]) || reachable([x + 1, y])), tag).toBe(true);
      }
    }
  });

  it("keeps every grocery fixture attached to its movable footprint", () => {
    for (const { kind } of DEFAULT_GROCERY_LAYOUT) {
      const variants = itemVariants(kind);
      expect(variants.length, kind).toBeGreaterThan(0);
      for (const pieces of variants) expect(pieces.length, kind).toBeGreaterThan(0);
    }
  });
});
