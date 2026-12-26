/**
 * The restaurant's floor, as furniture the owner places. The same rules run in the browser (to paint green and
 * red squares while placing) and on the server, which has the final say.
 *
 * Working furniture (tables, chairs, stoves, prep boards, pass-through counters, the host stand) stands on the
 * walking grid and is what guests and staff walk to. Everything else is for looks: it adds to the room's
 * ambiance, which raises tips, and never takes a square away from anybody. Rugs lie flat, pictures hang on the
 * back wall, and a plant or lamp stands on its square without stopping anyone walking past.
 *
 * The room itself (walls, kitchen tiles, fridge, desk, door) is public/stackacres-td/areas/restaurant/area.json,
 * drawn by art/stackacres-td/limezu/interiors.py.
 *
 * Gold leaves once per thing bought (lib/server/stackacres-service.ts) and enters nowhere here.
 */

import room from "@/public/stackacres-td/areas/restaurant/area.json";
import plans from "@/public/stackacres-td/areas/restaurant/piece-plans.json";
import type { Cell } from "./grocery-layout";

export const RESTAURANT_ROOM = { width: room.width, height: room.height, tile: room.tile } as const;
/** The kitchen's tiled floor. */
export const KITCHEN = { x: 14, y: 2, w: 11, h: 6 } as const;
/** Where guests come in and go out. */
export const RESTAURANT_DOOR: Cell = { tx: 13, ty: 15 };
const DOORSTEP: readonly Cell[] = [{ tx: 12, ty: 14 }, { tx: 13, ty: 14 }, { tx: 12, ty: 15 }, { tx: 13, ty: 15 }];
/** The squares in front of the fridge and the desk: whoever uses them stands here. */
const FIXED_USE: readonly Cell[] = [{ tx: 23, ty: 3 }, { tx: 22, ty: 15 }];
const WALL_ROW = 1;

export const RESTAURANT_ITEM_KINDS = [
  "host-stand", "table-wood", "table-check", "table-linen", "chair-oak", "chair-dark", "stove", "prep-board", "pass-counter",
  "palm", "ivy", "flowers", "lamp", "hearth", "bottle-shelf", "painting", "botanical", "wall-lights", "rug-red", "rug-gold", "rug-green",
] as const;
export type RestaurantItemKind = (typeof RESTAURANT_ITEM_KINDS)[number];

export function isRestaurantItemKind(value: string): value is RestaurantItemKind {
  return (RESTAURANT_ITEM_KINDS as readonly string[]).includes(value);
}

export type RestaurantRole = "host" | "table" | "chair" | "stove" | "prep" | "pass";

export interface RestaurantItemDef {
  label: string;
  blurb: string;
  group: "working" | "decor";
  /** What it is for. Decor has no role. */
  role?: RestaurantRole;
  w: number;
  h: number;
  on: "floor" | "wall" | "rug";
  gold: number;
  /** How many the room takes. */
  max: number;
  ambiance: number;
}

const working = (role: RestaurantRole, label: string, blurb: string, w: number, gold: number, max: number, ambiance = 0): RestaurantItemDef =>
  ({ label, blurb, group: "working", role, w, h: 1, on: "floor", gold, max, ambiance });
const decor = (label: string, blurb: string, w: number, h: number, on: RestaurantItemDef["on"], gold: number, max: number, ambiance: number): RestaurantItemDef =>
  ({ label, blurb, group: "decor", w, h, on, gold, max, ambiance });

export const RESTAURANT_ITEMS: Readonly<Record<RestaurantItemKind, RestaurantItemDef>> = {
  "host-stand": working("host", "Host Stand", "Guests are met here and shown to a table.", 1, 400, 1),
  "table-wood": working("table", "Oak Table", "Seats two, with a chair at each end.", 2, 300, 8),
  "table-check": working("table", "Checked Table", "A red checked cloth. Seats two.", 2, 450, 8, 1),
  "table-linen": working("table", "Linen Table", "A white cloth for dinner. Seats two.", 2, 700, 8, 2),
  "chair-oak": working("chair", "Oak Chair", "Goes at either end of a table.", 1, 80, 16),
  "chair-dark": working("chair", "Walnut Chair", "Goes at either end of a table.", 1, 140, 16, 1),
  stove: working("stove", "Stove", "One pan at a time. A second cook needs a second stove.", 1, 900, 4),
  "prep-board": working("prep", "Prep Board", "Where dishes get chopped.", 2, 500, 4),
  "pass-counter": working("pass", "Pass-Through Counter", "Plates go up here for a server to take.", 2, 500, 3),
  palm: decor("Potted Palm", "Tall and leafy.", 1, 1, "floor", 250, 4, 3),
  ivy: decor("Climbing Ivy", "Fills an empty corner.", 1, 1, "floor", 200, 4, 2),
  flowers: decor("Flower Vases", "Fresh cut, in three vases.", 2, 1, "floor", 350, 3, 4),
  lamp: decor("Floor Lamp", "A warm light by the wall.", 1, 1, "floor", 300, 4, 3),
  hearth: decor("Hearth", "A brick fireplace.", 2, 1, "floor", 1500, 1, 8),
  "bottle-shelf": decor("Bottle Shelf", "Three rows of bottles.", 2, 1, "floor", 600, 2, 4),
  painting: decor("Painting", "Bright colors for the back wall.", 1, 1, "wall", 300, 4, 3),
  botanical: decor("Leaf Print", "A small framed leaf.", 1, 1, "wall", 180, 4, 2),
  "wall-lights": decor("String Lights", "Strung along the back wall.", 2, 1, "wall", 400, 3, 4),
  "rug-red": decor("Red Rug", "Red and gold.", 4, 3, "rug", 500, 2, 4),
  "rug-gold": decor("Blue Rug", "Blue and gold.", 4, 3, "rug", 500, 2, 4),
  "rug-green": decor("Woven Rug", "Tan with a green border.", 3, 2, "rug", 350, 2, 3),
};

/** One piece the owner has: where its top-left square is, or null twice when it is in storage. */
export interface RestaurantPlacement {
  id: string;
  kind: RestaurantItemKind;
  tx: number | null;
  ty: number | null;
}
export interface PlacedRestaurantItem extends RestaurantPlacement {
  tx: number;
  ty: number;
}

export function isPlacedPiece(item: RestaurantPlacement): item is PlacedRestaurantItem {
  return item.tx !== null && item.ty !== null;
}

const start = (id: string, kind: RestaurantItemKind, tx: number, ty: number): PlacedRestaurantItem => ({ id, kind, tx, ty });

/** What stands in the restaurant the day it is bought: enough to open with, some decor, and floor left to fill. */
export const STARTING_RESTAURANT_LAYOUT: readonly PlacedRestaurantItem[] = [
  start("host-1", "host-stand", 11, 12),
  start("table-1", "table-wood", 4, 5), start("chair-1", "chair-oak", 3, 5), start("chair-2", "chair-oak", 6, 5),
  start("table-2", "table-wood", 4, 9), start("chair-3", "chair-oak", 3, 9), start("chair-4", "chair-oak", 6, 9),
  start("stove-1", "stove", 17, 2), start("prep-1", "prep-board", 19, 2), start("pass-1", "pass-counter", 17, 6),
  start("rug-1", "rug-red", 3, 4), start("rug-2", "rug-red", 3, 8),
  start("lights-1", "wall-lights", 4, 1), start("painting-1", "painting", 8, 1), start("leaf-1", "botanical", 15, 1),
  start("shelf-1", "bottle-shelf", 10, 2), start("lamp-1", "lamp", 1, 7),
  start("palm-1", "palm", 1, 2), start("palm-2", "palm", 1, 14),
];

export const cellKey = (c: Cell): string => `${c.tx},${c.ty}`;

export function pieceFootprint(kind: RestaurantItemKind, tx: number, ty: number): Cell[] {
  const { w, h } = RESTAURANT_ITEMS[kind];
  return Array.from({ length: w * h }, (_, i) => ({ tx: tx + (i % w), ty: ty + Math.floor(i / w) }));
}

const isSolid = (kind: RestaurantItemKind) => RESTAURANT_ITEMS[kind].group === "working";

/** Walls and the fixed furniture. */
export const RESTAURANT_WALLS: ReadonlySet<string> = new Set([...room.blocked, ...room.props.flatMap((prop) => prop.blocks)].map(([tx, ty]) => `${tx},${ty}`));

/** Every square nobody can walk over with this furniture down. */
export function restaurantBlocked(layout: readonly RestaurantPlacement[]): Set<string> {
  const blocked = new Set(RESTAURANT_WALLS);
  for (const item of layout) if (isPlacedPiece(item) && isSolid(item.kind)) for (const c of pieceFootprint(item.kind, item.tx, item.ty)) blocked.add(cellKey(c));
  return blocked;
}

export interface Seat {
  /** The chair's id. */
  id: string;
  at: Cell;
  facing: "left" | "right";
  /** The half of the table in front of them, where the plate goes. */
  plate: Cell;
  /** Where a server stands to reach it. */
  serveFrom: Cell;
}
export interface Station {
  id: string;
  at: Cell;
  /** Where a cook stands. */
  use: Cell;
  /** The other side of a pass-through counter, where a server picks up. */
  pickUp?: Cell;
}
export interface RestaurantPlan {
  host: Station | null;
  seats: Seat[];
  stoves: Station[];
  prep: Station[];
  pass: Station[];
  ambiance: number;
}

/** What the furniture adds up to: the seats and stations people use, and how nice the room is. */
export function restaurantPlan(layout: readonly RestaurantPlacement[]): RestaurantPlan {
  const placed = layout.filter(isPlacedPiece);
  const of = (role: RestaurantRole) => placed.filter((item) => RESTAURANT_ITEMS[item.kind].role === role);
  const station = (item: PlacedRestaurantItem): Station => ({ id: item.id, at: { tx: item.tx, ty: item.ty }, use: { tx: item.tx, ty: item.ty + 1 } });
  const chairs = new Map(of("chair").map((chair) => [`${chair.tx},${chair.ty}`, chair]));
  const seats: Seat[] = [];
  for (const table of of("table")) {
    const left = chairs.get(`${table.tx - 1},${table.ty}`);
    const right = chairs.get(`${table.tx + 2},${table.ty}`);
    if (left && chairs.delete(`${left.tx},${left.ty}`)) {
      seats.push({ id: left.id, at: { tx: left.tx, ty: left.ty }, facing: "right", plate: { tx: table.tx, ty: table.ty }, serveFrom: { tx: table.tx, ty: table.ty + 1 } });
    }
    if (right && chairs.delete(`${right.tx},${right.ty}`)) {
      seats.push({ id: right.id, at: { tx: right.tx, ty: right.ty }, facing: "left", plate: { tx: table.tx + 1, ty: table.ty }, serveFrom: { tx: table.tx + 1, ty: table.ty + 1 } });
    }
  }
  const host = of("host")[0];
  return {
    host: host ? { id: host.id, at: { tx: host.tx, ty: host.ty }, use: { tx: host.tx, ty: host.ty - 1 } } : null,
    seats,
    stoves: of("stove").map(station),
    prep: of("prep").map(station),
    pass: of("pass").map((item) => ({ id: item.id, at: { tx: item.tx, ty: item.ty }, use: { tx: item.tx, ty: item.ty - 1 }, pickUp: { tx: item.tx, ty: item.ty + 1 } })),
    ambiance: placed.reduce((sum, item) => sum + RESTAURANT_ITEMS[item.kind].ambiance, 0),
  };
}

/** Which picture a chair uses: it faces the table it is at. */
export function chairFaces(layout: readonly RestaurantPlacement[], chair: PlacedRestaurantItem): "l" | "r" {
  const atLeftOf = layout.some((item) => isPlacedPiece(item) && RESTAURANT_ITEMS[item.kind].role === "table" && item.ty === chair.ty && item.tx + 2 === chair.tx);
  return atLeftOf ? "l" : "r";
}

/** What has to be on the floor before the doors open, and is not. Empty when the restaurant can open. */
export function missingToOpen(plan: RestaurantPlan): string[] {
  return [
    plan.host ? null : "a host stand",
    plan.seats.length > 0 ? null : "a table with a chair at its end",
    plan.stoves.length > 0 ? null : "a stove",
    plan.pass.length > 0 ? null : "a pass-through counter",
  ].filter((thing): thing is string => thing !== null);
}

export type RestaurantArrangeProblem = "edge" | "wall" | "taken" | "door" | "kitchen" | "dining" | "path" | "max";

export const RESTAURANT_ARRANGE_MESSAGES: Readonly<Record<RestaurantArrangeProblem, string>> = {
  edge: "That's past the edge of the room.",
  wall: "That hangs on the back wall.",
  taken: "Something's already there.",
  door: "Keep the doorway clear.",
  kitchen: "That goes on the kitchen tiles.",
  dining: "That goes in the dining room.",
  path: "Somebody couldn't walk to where they're needed.",
  max: "The room has as many of those as it takes.",
};

const inKitchen = (c: Cell) => c.tx >= KITCHEN.x && c.tx < KITCHEN.x + KITCHEN.w && c.ty >= KITCHEN.y && c.ty < KITCHEN.y + KITCHEN.h;
const KITCHEN_ROLES: ReadonlySet<RestaurantRole> = new Set(["stove", "prep", "pass"]);

/** What is wrong with the floor laid out like this, or null. `alsoReach` are squares that must stay reachable (the farmer's). */
export function restaurantLayoutProblem(layout: readonly RestaurantPlacement[], alsoReach: readonly Cell[] = []): RestaurantArrangeProblem | null {
  for (const kind of RESTAURANT_ITEM_KINDS) if (layout.filter((item) => item.kind === kind).length > RESTAURANT_ITEMS[kind].max) return "max";
  const placed = layout.filter(isPlacedPiece);
  const used: Record<RestaurantItemDef["on"], Set<string>> = { floor: new Set(), wall: new Set(), rug: new Set() };
  const doorstep = new Set(DOORSTEP.map(cellKey));
  for (const item of placed) {
    const def = RESTAURANT_ITEMS[item.kind];
    for (const cell of pieceFootprint(item.kind, item.tx, item.ty)) {
      const key = cellKey(cell);
      if (def.on === "wall") {
        if (cell.ty !== WALL_ROW) return "wall";
        if (cell.tx < 1 || cell.tx > RESTAURANT_ROOM.width - 2) return "edge";
      } else if (cell.tx < 1 || cell.tx > RESTAURANT_ROOM.width - 2 || cell.ty < 2 || cell.ty > RESTAURANT_ROOM.height - 2) return "edge";
      if (used[def.on].has(key) || (def.on === "floor" && RESTAURANT_WALLS.has(key))) return "taken";
      if (def.on === "floor" && doorstep.has(key)) return "door";
      if (def.role && KITCHEN_ROLES.has(def.role) && !inKitchen(cell)) return "kitchen";
      if (def.role && !KITCHEN_ROLES.has(def.role) && inKitchen(cell)) return "dining";
      used[def.on].add(key);
    }
  }
  const blocked = restaurantBlocked(placed);
  const reached = reachable(blocked);
  const plan = restaurantPlan(placed);
  const need: Cell[] = [
    ...alsoReach, ...FIXED_USE,
    ...[...plan.stoves, ...plan.prep, ...plan.pass].flatMap((s) => (s.pickUp ? [s.use, s.pickUp] : [s.use])),
    ...(plan.host ? [plan.host.use] : []),
    ...plan.seats.map((seat) => seat.serveFrom),
  ];
  if (need.some((cell) => !reached.has(cellKey(cell)))) return "path";
  if (plan.seats.some((seat) => seatApproach(seat, reached) === null)) return "path";
  return null;
}

function reachable(blocked: ReadonlySet<string>): Set<string> {
  const reached = new Set([cellKey(RESTAURANT_DOOR)]);
  const queue: Cell[] = [RESTAURANT_DOOR];
  for (let head = 0; head < queue.length; head++) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = { tx: queue[head].tx + dx, ty: queue[head].ty + dy };
      const key = cellKey(next);
      if (next.tx < 0 || next.ty < 0 || next.tx >= RESTAURANT_ROOM.width || next.ty >= RESTAURANT_ROOM.height || reached.has(key) || blocked.has(key)) continue;
      reached.add(key);
      queue.push(next);
    }
  }
  return reached;
}

/** The open square a guest sits down from: in front of the chair, behind it, or above it. */
export function seatApproach(seat: Seat, open: { has: (key: string) => boolean }): Cell | null {
  const { tx, ty } = seat.at;
  const back = seat.facing === "right" ? -1 : 1;
  return [{ tx, ty: ty + 1 }, { tx: tx + back, ty }, { tx, ty: ty - 1 }].find((cell) => open.has(cellKey(cell))) ?? null;
}

/** `layout` with `item` in place of the one that has its id, or added. */
export function withPiece(layout: readonly RestaurantPlacement[], item: RestaurantPlacement): RestaurantPlacement[] {
  return layout.some((had) => had.id === item.id) ? layout.map((had) => (had.id === item.id ? item : had)) : [...layout, item];
}

/** The piece on a square, a standing one before a rug. */
export function pieceAt(layout: readonly RestaurantPlacement[], cell: Cell): PlacedRestaurantItem | null {
  const hits = layout.filter(isPlacedPiece).filter((item) => pieceFootprint(item.kind, item.tx, item.ty).some((c) => c.tx === cell.tx && c.ty === cell.ty));
  return hits.find((item) => RESTAURANT_ITEMS[item.kind].on !== "rug") ?? hits[0] ?? null;
}

/** What tapping a working piece does, as its prop tag. */
const PIECE_TAGS: Partial<Record<RestaurantRole, string>> = { stove: "restaurant-cook", prep: "restaurant-prep", pass: "restaurant-plate" };

interface RoomSpec {
  props: readonly unknown[];
  blocked: readonly (readonly [number, number])[];
}

/** The empty room with the owner's furniture in it, ready to draw. Pieces come off the room's "pieces" sheet. */
export function composeRestaurantRoom<T extends RoomSpec>(base: T, layout: readonly RestaurantPlacement[]): T {
  const placed = layout.filter(isPlacedPiece);
  const props = placed.flatMap((item) => {
    const def = RESTAURANT_ITEMS[item.kind];
    const tag = def.role === "chair" ? `restaurant-seat:${item.id}` : def.role && PIECE_TAGS[def.role];
    return restaurantPieces(item.kind, def.role === "chair" ? chairFaces(layout, item) : "r").map((piece) => ({
      frame: piece.frame,
      frames: [piece.frame],
      x: item.tx * room.tile + piece.x,
      y: item.ty * room.tile + piece.y,
      ax: piece.ax,
      ay: piece.ay,
      w: piece.w,
      h: piece.h,
      scale: piece.scale,
      blocks: [] as [number, number][],
      atlas: "pieces:restaurant",
      ...(tag ? { tag } : {}),
      ...(def.on === "rug" ? { flat: true, passable: true } : {}),
    }));
  });
  const blocked = [...restaurantBlocked(layout)].map((key) => key.split(",").map(Number) as [number, number]);
  return { ...base, props: [...base.props, ...props], blocked };
}

/** The same string for the same floor, whatever order it is stored in. */
export function restaurantFingerprint(layout: readonly RestaurantPlacement[]): string {
  return layout.filter(isPlacedPiece).map((item) => `${item.id}:${item.kind}@${item.tx},${item.ty}`).sort().join("|");
}

export interface RestaurantPiece {
  frame: string;
  x: number;
  y: number;
  ax: number;
  ay: number;
  w: number;
  h: number;
  scale: number;
  flat?: boolean;
}

/** The pictures of a kind, in map pixels from its top-left square. `faces` only matters to a chair. */
export function restaurantPieces(kind: RestaurantItemKind, faces: "l" | "r" = "r"): readonly RestaurantPiece[] {
  return piecesNamed(RESTAURANT_ITEMS[kind].role === "chair" ? `${kind}-${faces}` : kind);
}

export function piecesNamed(name: string): readonly RestaurantPiece[] {
  return (plans as Readonly<Record<string, readonly RestaurantPiece[]>>)[name] ?? [];
}

/** The picture that stands for a kind in a list. */
export function pictureOf(kind: RestaurantItemKind): string {
  return RESTAURANT_ITEMS[kind].role === "chair" ? `${kind}-r` : kind;
}
