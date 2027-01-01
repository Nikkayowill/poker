import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { composeGroceryRoom, DEFAULT_GROCERY_LAYOUT, GROCERY_ITEMS, GROCERY_ITEM_KINDS, GROCERY_SHELL, itemVariants, layoutProblem, OWNER_SQUARES } from "@/lib/stackacres/grocery-layout";
import { composeRestaurantRoom, RESTAURANT_ITEMS, RESTAURANT_ITEM_KINDS, restaurantPieces, restaurantBlocked, restaurantLayoutProblem, STARTING_BAKERY_LAYOUT, STARTING_RESTAURANT_LAYOUT } from "@/lib/stackacres/restaurant-layout";
import { tileKey, tilePath } from "./movement";

type Cell = [number, number];
interface Room {
  width: number;
  height: number;
  tile: number;
  spawn: { x: number; y: number };
  exits: { x: number; y: number; w: number; to: string }[];
  blocked: Cell[];
  props: { blocks: Cell[]; tag?: string; flat?: boolean; x: number; y: number; w: number; h: number; ax: number; ay: number }[];
  zones: { tag: string; x: number; y: number; w: number; h: number }[];
}

const stops = {
  lounge: ["lounge-card-table", "lounge-barkeep"],
  restaurant: ["restaurant-fridge", "restaurant-desk"],
  bakery: ["restaurant-fridge", "restaurant-desk"],
  grocery: ["desk", "seeds", "jobboard", "customer-service"],
  postoffice: ["postoffice-counter"],
  generalstore: ["generalstore-counter"],
  elevator: ["elevator-counter"],
  salebarn: ["salebarn-counter"],
  gym: ["gym-bag", "gym-weights", "gym-treadmill", "gym-rest"],
};

// A walkable destination inside each new wing and a point in its exterior notch.
const outlines: Record<string, { inside: Cell[]; outside: Cell }> = {
  lounge: { inside: [[4, 17], [21, 17]], outside: [13, 19] },
  restaurant: { inside: [[39, 15]], outside: [39, 5] },
  bakery: { inside: [[3, 17], [23, 4]], outside: [14, 17] },
  grocery: { inside: [[5, 22]], outside: [21, 22] },
  postoffice: { inside: [[10, 9]], outside: [2, 10] },
  generalstore: { inside: [[23, 9]], outside: [23, 3] },
  elevator: { inside: [[3, 15]], outside: [16, 10] },
  salebarn: { inside: [[13, 10]], outside: [3, 10] },
  gym: { inside: [[7, 17]], outside: [15, 17] },
};

describe("Town Square interiors", () => {
  it.each(Object.entries(stops))("keeps %s services and the return door reachable", (name, tags) => {
    const file = name === "bakery" ? "restaurant/bakery" : `${name}/area`;
    const room: Room = JSON.parse(readFileSync(`public/stackacres-td/areas/${file}.json`, "utf8"));
    const { width, height, tile, spawn, props } = room;
    const blocked = name === "restaurant" || name === "bakery"
      ? restaurantBlocked(name === "bakery" ? STARTING_BAKERY_LAYOUT : STARTING_RESTAURANT_LAYOUT, name)
      : new Set([...room.blocked, ...props.flatMap(p => p.blocks)].map(([x, y]) => tileKey(x, y)));
    const cell = (x: number, y: number): Cell => [Math.floor(x / tile), Math.floor(y / tile)];
    const start = cell(spawn.x, spawn.y);
    const reachable = (to: Cell) => tilePath({ width, height, tile, blocked }, start, to) !== null;
    expect(reachable(start)).toBe(true);
    for (const point of outlines[name].inside) expect(reachable(point), point.join(",")).toBe(true);
    expect(blocked.has(tileKey(...outlines[name].outside))).toBe(true);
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

  it("keeps the service hall and attached rooms outside player placement grids", () => {
    expect(layoutProblem([...DEFAULT_GROCERY_LAYOUT, { id: "hall", kind: "fern", tx: 5, ty: 22 }])).toBe("edge");
    for (const venue of ["bakery", "restaurant"] as const) {
      const layout = venue === "bakery" ? STARTING_BAKERY_LAYOUT : STARTING_RESTAURANT_LAYOUT;
      const [tx, ty] = outlines[venue].inside[0];
      expect(restaurantLayoutProblem([...layout, { id: "wing", kind: "ivy", tx, ty }], [], venue)).toBe("edge");
    }
  });

  it("numbers the six till housings in queue order even after the player rearranges them", () => {
    const frames = itemVariants("lane").map(([piece]) => piece.frame);
    expect(new Set(frames).size).toBe(GROCERY_ITEMS.lane.max);
    const atlas = JSON.parse(readFileSync("public/stackacres-td/areas/grocery/props.json", "utf8"));
    const lanes = [16, 10, 13, 1, 7, 4].map(tx => ({ id: String(tx), kind: "lane" as const, tx, ty: 12 }));
    const room = composeGroceryRoom(GROCERY_SHELL, lanes);
    for (const [n, frame] of frames.entries()) {
      const sign = room.props.find(p => p.frame === frame)!;
      const queue = room.zones.find(z => z.tag === `till:${n}:pay`)!;
      for (const part of [frame, `${frame}-chair`, `${frame}-counter`]) {
        expect(atlas.frames[part].frame).toMatchObject({ w: sign.w, h: sign.h });
      }
      const clerk = room.zones.find(z => z.tag === `till:${n}:clerk`)!;
      expect(sign.checkout).toEqual({ tx: clerk.x / room.tile, ty: clerk.y / room.tile });
      expect(sign.x - sign.ax).toBe(queue.x + room.tile);
      expect(sign.y).toBe(queue.y + room.tile - 1);
    }
  });

  it.each(["bakery", "restaurant"] as const)("rolls up only the %s runner under a player rug", venue => {
    const file = venue === "bakery" ? "bakery" : "area";
    const base = JSON.parse(readFileSync(`public/stackacres-td/areas/restaurant/${file}.json`, "utf8")) as Room;
    const layout = venue === "bakery" ? STARTING_BAKERY_LAYOUT : STARTING_RESTAURANT_LAYOUT;
    const [runner] = base.props.filter(p => p.flat);
    const compose = (tx: number) => composeRestaurantRoom(base, [
      ...layout, { id: "custom", kind: "rug-green", tx, ty: venue === "bakery" ? 8 : 13 },
    ], venue);
    const door = base.exits[0];
    expect(runner.x).toBe(door.x + door.w / 2);
    expect(runner.w).toBeLessThan(door.w);
    expect(composeRestaurantRoom(base, layout, venue).props).toContain(runner);
    const edge = door.x / base.tile;
    expect(compose(edge - 2).props).not.toContain(runner);
    expect(compose(edge - 3).props).toContain(runner);
    expect(compose(edge - 2).blocked).toEqual(compose(edge - 3).blocked);
  });

  it("fits movable decor and both seat directions inside their assigned columns", () => {
    for (const kind of RESTAURANT_ITEM_KINDS) {
      for (const face of ["l", "r"] as const) {
        const [piece] = restaurantPieces(kind, face);
        expect(piece.x - piece.ax, kind).toBeGreaterThanOrEqual(0);
        expect(piece.x - piece.ax + piece.w, kind).toBeLessThanOrEqual(RESTAURANT_ITEMS[kind].w * 16);
      }
    }
    for (const kind of GROCERY_ITEM_KINDS) {
      const def = GROCERY_ITEMS[kind];
      if (def.group !== "decor") continue;
      for (const pieces of itemVariants(kind)) {
        for (const piece of pieces) {
          expect(piece.x - piece.ax, kind).toBeGreaterThanOrEqual(0);
          expect(piece.x - piece.ax + piece.w, kind).toBeLessThanOrEqual(def.w * 16);
        }
      }
    }
  });

  it("keeps the dressed tables and both host stands within their movable widths", () => {
    for (const kind of ["table-wood", "table-check", "table-rose", "table-wine", "table-linen", "host-stand"] as const) {
      for (const venue of ["restaurant", "bakery"] as const) {
        const [piece] = restaurantPieces(kind, "r", venue);
        const left = piece.x - piece.ax;
        expect(left).toBeGreaterThanOrEqual(0);
        expect(left + piece.w).toBeLessThanOrEqual(kind === "host-stand" ? 16 : 32);
        expect(piece.y).toBe(15);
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
