/** The player's house: every piece of furniture in it, where it stands, and where it may stand. */

import room from "@/public/stackacres-td/areas/farmhouse/area.json";
import plans from "@/public/stackacres-td/areas/farmhouse/piece-plans.json";
import type { Cell } from "./grocery-layout";

export const HOUSE_ITEM_KINDS = [
  "bed", "bed-blue", "bed-green", "bunk-bed", "crib", "nightstand", "wardrobe", "wardrobe-wide", "cupboard", "vanity", "sideboard", "mirror",
  "sofa", "armchair", "wood-chair", "stool", "bench", "coffee-table", "table-big", "bookcase", "fireplace", "wood-stove",
  "stove", "fridge", "counter", "sink", "table", "table-check", "chair", "bathtub", "toilet", "bath-sink", "washer", "laundry",
  "plant-small", "plant-tall", "plant-bushy", "palm", "vase", "floor-lamp", "clock", "globe", "screen", "aquarium", "rod-rack", "dollhouse", "christmas-tree", "nutcracker",
  "rug-blue", "rug-red", "rug-purple", "rug-orange", "rug-round", "rug-pink", "rug-green", "mat-red", "bath-mat",
  "window", "window-red", "curtain-brown", "curtain-red", "painting-sunset", "painting-field", "painting-fish", "map", "utensils", "tools", "wreath", "stocking",
] as const;
export type HouseItemKind = (typeof HOUSE_ITEM_KINDS)[number];

export function isHouseItemKind(value: unknown): value is HouseItemKind {
  return typeof value === "string" && (HOUSE_ITEM_KINDS as readonly string[]).includes(value);
}

export type HouseGroup = "rooms" | "kitchen" | "decor" | "rugs";
export const HOUSE_GROUPS: readonly { id: HouseGroup; label: string }[] = [
  { id: "rooms", label: "Furniture" },
  { id: "kitchen", label: "Kitchen and bath" },
  { id: "decor", label: "Decor" },
  { id: "rugs", label: "Rugs and walls" },
];

type HouseRole = "bed" | "stove" | "mirror" | "table" | "seat";

interface HouseItemDef {
  label: string;
  group: HouseGroup;
  role?: HouseRole;
  w: number;
  h: number;
  on: "floor" | "wall" | "rug";
  max: number;
}

const item = (label: string, group: HouseGroup, w: number, h = 1, role?: HouseRole, max = 4): HouseItemDef => ({ label, group, w, h, on: "floor", max, ...(role ? { role } : {}) });
const rug = (label: string, w: number, h: number): HouseItemDef => ({ label, group: "rugs", w, h, on: "rug", max: 4 });
const wall = (label: string, w: number): HouseItemDef => ({ label, group: "rugs", w, h: 1, on: "wall", max: 4 });

/** Everything here is free until it is given a price. */
export const HOUSE_ITEMS: Readonly<Record<HouseItemKind, HouseItemDef>> = {
  bed: item("Double Bed", "rooms", 2, 2, "bed"),
  "bed-blue": item("Blue Bed", "rooms", 2, 2, "bed"),
  "bed-green": item("Striped Bed", "rooms", 2, 2, "bed"),
  "bunk-bed": item("Bunk Bed", "rooms", 3, 2, "bed"),
  crib: item("Crib", "rooms", 2),
  nightstand: item("Nightstand", "rooms", 1),
  wardrobe: item("Wardrobe", "rooms", 1),
  "wardrobe-wide": item("Wide Wardrobe", "rooms", 2),
  cupboard: item("Glass Cupboard", "rooms", 2),
  vanity: item("Vanity", "rooms", 2),
  sideboard: item("Sideboard", "rooms", 2),
  mirror: item("Standing Mirror", "rooms", 1, 1, "mirror"),
  sofa: item("Sofa", "rooms", 3),
  armchair: item("Armchair", "rooms", 1, 1, "seat", 8),
  "wood-chair": item("Wooden Chair", "rooms", 1, 1, undefined, 8),
  stool: item("Stool", "rooms", 1, 1, undefined, 8),
  bench: item("Bench", "rooms", 2),
  "coffee-table": item("Coffee Table", "rooms", 2, 1, "table"),
  "table-big": item("Big Table", "rooms", 3, 2, "table"),
  bookcase: item("Bookcase", "rooms", 2),
  fireplace: item("Fireplace", "rooms", 2),
  "wood-stove": item("Unlit Fireplace", "rooms", 2),
  stove: item("Stove", "kitchen", 1, 1, "stove"),
  fridge: item("Fridge", "kitchen", 1),
  counter: item("Kitchen Counter", "kitchen", 2),
  sink: item("Kitchen Sink", "kitchen", 2),
  table: item("Dining Table", "kitchen", 2, 2, "table"),
  "table-check": item("Checked Table", "kitchen", 2, 2, "table"),
  chair: item("Kitchen Chair", "kitchen", 1, 1, "seat", 12),
  bathtub: item("Bathtub", "kitchen", 2, 2),
  toilet: item("Toilet", "kitchen", 1),
  "bath-sink": item("Bathroom Sink", "kitchen", 2),
  washer: item("Washing Machine", "kitchen", 1),
  laundry: item("Laundry Basket", "kitchen", 1),
  "plant-small": item("Small Plant", "decor", 1, 1, undefined, 8),
  "plant-tall": item("Potted Tree", "decor", 1, 1, undefined, 8),
  "plant-bushy": item("Bushy Plant", "decor", 1, 1, undefined, 8),
  palm: item("Potted Palm", "decor", 1, 1, undefined, 8),
  vase: item("Vase", "decor", 1),
  "floor-lamp": item("Floor Lamp", "decor", 1),
  clock: item("Grandfather Clock", "decor", 1),
  globe: item("Globe", "decor", 1),
  screen: item("Folding Screen", "decor", 3),
  aquarium: item("Terrarium", "decor", 2),
  "rod-rack": item("Rod Rack", "decor", 2),
  dollhouse: item("Dollhouse", "decor", 2),
  "christmas-tree": item("Christmas Tree", "decor", 2),
  nutcracker: item("Nutcracker", "decor", 1),
  "rug-blue": rug("Blue Rug", 4, 3),
  "rug-red": rug("Red Rug", 4, 3),
  "rug-purple": rug("Purple Rug", 4, 4),
  "rug-orange": rug("Tan Round Rug", 2, 2),
  "rug-round": rug("White Round Rug", 4, 3),
  "rug-pink": rug("Pink Round Rug", 2, 2),
  "rug-green": rug("Green Rug", 2, 2),
  "mat-red": rug("Door Mat", 2, 1),
  "bath-mat": rug("Striped Mat", 2, 1),
  window: wall("Window", 2),
  "window-red": wall("Red Window", 2),
  "curtain-brown": wall("Brown Curtains", 2),
  "curtain-red": wall("Red Curtains", 2),
  "painting-sunset": wall("Sunset Painting", 2),
  "painting-field": wall("Field Painting", 1),
  "painting-fish": wall("Fish Painting", 2),
  map: wall("World Map", 2),
  utensils: wall("Kitchen Tools", 2),
  tools: wall("Wall Tools", 2),
  wreath: wall("Wreath", 1),
  stocking: wall("Stocking", 1),
};

/** Squares are null while the piece is in storage. */
export interface HousePlacement {
  id: string;
  kind: HouseItemKind;
  tx: number | null;
  ty: number | null;
}
interface PlacedHouseItem extends HousePlacement {
  tx: number;
  ty: number;
}

export function isPlacedInHouse(piece: HousePlacement): piece is PlacedHouseItem {
  return piece.tx !== null && piece.ty !== null;
}

const start = (id: string, kind: HouseItemKind, tx: number, ty: number): PlacedHouseItem => ({ id, kind, tx, ty });

export const STARTING_HOUSE_LAYOUT: readonly PlacedHouseItem[] = [
  start("utensils-1", "utensils", 2, 1), start("window-1", "window", 4, 1), start("curtain-1", "curtain-brown", 15, 1),
  start("fridge-1", "fridge", 1, 2), start("counter-1", "counter", 2, 2), start("sink-1", "sink", 4, 2), start("stove-1", "stove", 6, 2),
  start("table-1", "table", 3, 5), start("chair-1", "chair", 2, 6), start("chair-2", "chair", 5, 6),
  start("bookcase-1", "bookcase", 7, 2), start("fireplace-1", "fireplace", 9, 2), start("bookcase-2", "bookcase", 11, 2),
  start("coffee-1", "coffee-table", 9, 6), start("armchair-1", "armchair", 8, 6), start("armchair-2", "armchair", 11, 6),
  start("wardrobe-1", "wardrobe", 13, 2), start("nightstand-1", "nightstand", 14, 2), start("bed-1", "bed", 15, 2), start("nightstand-2", "nightstand", 17, 2), start("mirror-1", "mirror", 18, 2),
  start("plant-1", "plant-tall", 1, 9), start("plant-2", "plant-small", 8, 9), start("plant-3", "plant-small", 11, 9), start("plant-4", "plant-tall", 18, 9),
  start("rug-1", "rug-blue", 2, 5), start("rug-2", "rug-purple", 8, 4), start("rug-3", "rug-orange", 15, 4), start("mat-1", "mat-red", 9, 9),
];

/** A piece from a save, or null for one this version does not know. */
function parsePiece(value: unknown): HousePlacement | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, kind, tx, ty } = value as Record<string, unknown>;
  if (typeof id !== "string" || id === "" || !isHouseItemKind(kind)) return null;
  const standing = Number.isInteger(tx) && Number.isInteger(ty);
  return { id, kind, tx: standing ? (tx as number) : null, ty: standing ? (ty as number) : null };
}

export function parseHouseLayout(value: unknown): HousePlacement[] {
  return Array.isArray(value) ? value.map(parsePiece).filter((piece): piece is HousePlacement => piece !== null) : [];
}

const WALL_ROW = 1;
const FRONT_ROW = room.height - 2;
export const HOUSE_DOOR: Cell = { tx: Math.floor(room.spawn.x / room.tile), ty: Math.floor(room.spawn.y / room.tile) };
const DOORWAY = [HOUSE_DOOR, { tx: HOUSE_DOOR.tx - 1, ty: HOUSE_DOOR.ty }];
const WALLS: ReadonlySet<string> = new Set((room.blocked as [number, number][]).map(([tx, ty]) => `${tx},${ty}`));

const keyOf = (cell: Cell): string => `${cell.tx},${cell.ty}`;

export function houseFootprint(kind: HouseItemKind, tx: number, ty: number): Cell[] {
  const { w, h } = HOUSE_ITEMS[kind];
  return Array.from({ length: w * h }, (_, i) => ({ tx: tx + (i % w), ty: ty + Math.floor(i / w) }));
}

/** Where a tap puts a piece: centred on it, slid inside the room, and always on the back wall if it hangs there. */
export function houseSquareFor(kind: HouseItemKind, tap: Cell): Cell {
  const { w, h, on } = HOUSE_ITEMS[kind];
  const within = (at: number, from: number, to: number) => Math.min(Math.max(at, from), to);
  return {
    tx: within(tap.tx - Math.floor((w - 1) / 2), 1, room.width - 1 - w),
    ty: on === "wall" ? WALL_ROW : within(tap.ty - Math.floor((h - 1) / 2), WALL_ROW + 1, FRONT_ROW + 1 - h),
  };
}

type HouseProblem = "edge" | "wall" | "taken" | "door" | "path" | "max";

export const HOUSE_PROBLEMS: Readonly<Record<HouseProblem, string>> = {
  edge: "That's past the edge of the room.",
  wall: "That hangs on the back wall.",
  taken: "Something's already there.",
  door: "Keep the doorway clear.",
  path: "Leave a way from the door to the bed, stove and mirror.",
  max: "The house has as many of those as it takes.",
};

/** The squares he has to be able to stand on to use a piece: the row in front of it. */
function usedFrom(piece: PlacedHouseItem): Cell[] {
  const { role, w, h } = HOUSE_ITEMS[piece.kind];
  if (role !== "bed" && role !== "stove" && role !== "mirror") return [];
  return Array.from({ length: w }, (_, i) => ({ tx: piece.tx + i, ty: piece.ty + h }));
}

/** What is wrong with this floor, or null. */
export function houseLayoutProblem(layout: readonly HousePlacement[]): HouseProblem | null {
  const counts = new Map<HouseItemKind, number>();
  for (const { kind } of layout) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  for (const [kind, count] of counts) if (count > HOUSE_ITEMS[kind].max) return "max";

  const placed = layout.filter(isPlacedInHouse);
  const used = { floor: new Set<string>(), wall: new Set<string>(), rug: new Set<string>() };
  for (const piece of placed) {
    const { on } = HOUSE_ITEMS[piece.kind];
    for (const cell of houseFootprint(piece.kind, piece.tx, piece.ty)) {
      if (on === "wall" && cell.ty !== WALL_ROW) return "wall";
      if (cell.tx < 1 || cell.tx > room.width - 2 || (on !== "wall" && (cell.ty < 2 || cell.ty > FRONT_ROW))) return "edge";
      if (used[on].has(keyOf(cell))) return "taken";
      if (on === "floor" && DOORWAY.some((door) => keyOf(door) === keyOf(cell))) return "door";
      used[on].add(keyOf(cell));
    }
  }
  const reached = reachable(used.floor);
  for (const piece of placed) {
    const from = usedFrom(piece);
    if (from.length > 0 && !from.some((cell) => reached.has(keyOf(cell)))) return "path";
  }
  return null;
}

function reachable(solid: ReadonlySet<string>): Set<string> {
  const reached = new Set([keyOf(HOUSE_DOOR)]);
  const queue: Cell[] = [HOUSE_DOOR];
  for (let head = 0; head < queue.length; head++) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = { tx: queue[head].tx + dx, ty: queue[head].ty + dy };
      const key = keyOf(next);
      if (next.tx < 0 || next.ty < 0 || next.tx >= room.width || next.ty >= room.height || reached.has(key) || WALLS.has(key) || solid.has(key)) continue;
      reached.add(key);
      queue.push(next);
    }
  }
  return reached;
}

/** Where the farmer stands once the room looks like this: the same square, or the nearest one they can walk out from. */
export function houseStandingSquare(layout: readonly HousePlacement[], at: Cell): Cell {
  const solid = new Set(layout.filter(isPlacedInHouse).filter(({ kind }) => HOUSE_ITEMS[kind].on === "floor").flatMap((piece) => houseFootprint(piece.kind, piece.tx, piece.ty).map(keyOf)));
  const reached = reachable(solid);
  if (reached.has(keyOf(at))) return at;
  const away = (cell: Cell) => Math.hypot(cell.tx - at.tx, cell.ty - at.ty);
  let best = HOUSE_DOOR;
  for (let ty = WALL_ROW + 1; ty <= FRONT_ROW; ty++) {
    for (let tx = 1; tx < room.width - 1; tx++) if (reached.has(keyOf({ tx, ty })) && away({ tx, ty }) < away(best)) best = { tx, ty };
  }
  return best;
}

export function withHousePiece(layout: readonly HousePlacement[], piece: HousePlacement): HousePlacement[] {
  return layout.some((had) => had.id === piece.id) ? layout.map((had) => (had.id === piece.id ? piece : had)) : [...layout, piece];
}

export function emptiedHouse(layout: readonly HousePlacement[]): HousePlacement[] {
  return layout.map((piece) => ({ ...piece, tx: null, ty: null }));
}

/** The piece under a tap. Furniture is drawn taller than its squares, so the square above one counts as it too. */
export function housePieceAt(layout: readonly HousePlacement[], cell: Cell): PlacedHouseItem | null {
  const at = (on: HouseItemDef["on"], tx: number, ty: number) =>
    layout.filter(isPlacedInHouse).find((piece) => HOUSE_ITEMS[piece.kind].on === on && houseFootprint(piece.kind, piece.tx, piece.ty).some((c) => c.tx === tx && c.ty === ty));
  const { tx, ty } = cell;
  return at("wall", tx, ty) ?? at("floor", tx, ty) ?? at("floor", tx, ty + 1) ?? at("rug", tx, ty) ?? null;
}

interface HousePiece {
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

/** A seat faces the table on its left, and otherwise looks right. */
export function houseFrameName(layout: readonly HousePlacement[], piece: { kind: HouseItemKind; tx: number; ty: number }): string {
  if (piece.kind !== "chair" && piece.kind !== "armchair") return piece.kind;
  const tableOnLeft = layout.filter(isPlacedInHouse).some((other) =>
    HOUSE_ITEMS[other.kind].role === "table" && houseFootprint(other.kind, other.tx, other.ty).some((c) => c.tx === piece.tx - 1 && c.ty === piece.ty));
  return `${piece.kind}-${tableOnLeft ? "l" : "r"}`;
}

export function housePieces(frame: string): readonly HousePiece[] {
  return (plans as Readonly<Record<string, readonly HousePiece[]>>)[frame] ?? [];
}

/** Names one standing piece: no two of a kind share a square. */
export function houseSpot(piece: { kind: HouseItemKind; tx: number; ty: number }): string {
  return `${piece.kind}@${piece.tx},${piece.ty}`;
}

const TAGS: Partial<Record<HouseRole, string>> = { stove: "farmhouse", bed: "bed", mirror: "mirror" };

/** Where a lit piece shines from, measured from its top left square. */
const GLOWS: Partial<Record<HouseItemKind, { x: number; y: number }>> = { fireplace: { x: 16, y: 16 }, nightstand: { x: 8, y: 8 }, "floor-lamp": { x: 8, y: -8 } };

interface HouseRoom {
  props: readonly unknown[];
  blocked: readonly (readonly [number, number])[];
  lights: readonly { kind: string; x: number; y: number }[];
}

export function composeHouse<T extends HouseRoom>(base: T, layout: readonly HousePlacement[]): T {
  const placed = layout.filter(isPlacedInHouse);
  const props = placed.flatMap((piece) => {
    const def = HOUSE_ITEMS[piece.kind];
    const tag = def.role && TAGS[def.role];
    const blocks = def.on === "floor" ? houseFootprint(piece.kind, piece.tx, piece.ty).map((c) => [c.tx, c.ty] as [number, number]) : [];
    return housePieces(houseFrameName(layout, piece)).map((part) => ({
      frame: part.frame, frames: [part.frame], x: piece.tx * room.tile + part.x, y: piece.ty * room.tile + part.y,
      ax: part.ax, ay: part.ay, w: part.w, h: part.h, scale: part.scale, blocks, atlas: "pieces:farmhouse", piece: houseSpot(piece),
      ...(tag ? { tag } : {}),
      ...(def.on === "rug" ? { flat: true, passable: true } : {}),
    }));
  });
  const lights = placed.flatMap((piece) => {
    const glow = GLOWS[piece.kind];
    return glow ? [{ kind: "lamp", x: piece.tx * room.tile + glow.x, y: piece.ty * room.tile + glow.y }] : [];
  });
  return { ...base, props: [...base.props, ...props], lights: [...base.lights, ...lights] };
}

/** The same string for the same floor, whatever order it is stored in. Without the ids: a new piece gets its real one
 *  from the server a moment after it is drawn, and that is not a reason to draw the room again. */
export function houseFingerprint(layout: readonly HousePlacement[]): string {
  return layout.filter(isPlacedInHouse).map(houseSpot).sort().join("|");
}
