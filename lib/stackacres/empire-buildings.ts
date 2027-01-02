/** The buildings a player buys and places on the Far Field (the "empire" area), and where one may go. */

import homesteadArea from "@/public/stackacres-td/areas/homestead/area.json";
import empireArea from "@/public/stackacres-td/areas/empire/area.json";
import { FAR_FIELD_TIMBER } from "./far-field-timber";
import { isHomesteadGrass } from "./homestead-grass";
import type { MaterialCost } from "./machine-items";
import { isYardDecor, YARD_DECOR, YARD_DECOR_CAP, YARD_DECOR_KINDS, type YardDecorKind } from "./yard-decor";

// The grocery is not here on purpose: it stands in the city, already running, and is bought through its manager
// (docs/stackacres-second-map-direction.md).
/** In the order the builder lists them. The Workshop is first: the first loaf needs it. */
const BUILDING_KINDS = ["woodshed", "coop", "barn", "pen", "greenhouse", "fence", "doghouse", "stall", "scarecrow", "tractor", "silo"] as const;
export type EmpireBuildingKind = (typeof BUILDING_KINDS)[number] | YardDecorKind;
export const EMPIRE_BUILDING_KINDS: readonly EmpireBuildingKind[] = [...BUILDING_KINDS, ...YARD_DECOR_KINDS];
export const BUILDING_AREAS = ["homestead", "empire"] as const;
export type BuildingArea = (typeof BUILDING_AREAS)[number];

interface EmpireBuildingDef {
  label: string;
  blurb: string;
  gold: number;
  materials: readonly MaterialCost[];
  /** Squares across, for the whole picture: a bucket or woodpile at the side counts, or a fence beside it is hidden. */
  w: number;
  h: number;
  doorDx: number | null;
  areas: readonly BuildingArea[];
  /** Where it can be bought. Kinds sold nowhere can still be placed and moved by a farm that has one. */
  soldIn: readonly BuildingArea[];
}

const COOP_FENCE_COUNT = 4;
const COOP_FENCE_HINT = `A home for hens. Put ${COOP_FENCE_COUNT} pieces of fence right against its sides.`;

/** Every square touching a side of this building, where a fence counts for a coop. */
export function squaresBeside(building: PlacedEmpireBuilding): Tile[] {
  const own = buildingTiles(building.kind, building.tx, building.ty);
  const inside = new Set(own.map((at) => key(at.tx, at.ty)));
  const beside = new Map<string, Tile>();
  for (const { tx, ty } of own) {
    for (const at of [{ tx: tx - 1, ty }, { tx: tx + 1, ty }, { tx, ty: ty - 1 }, { tx, ty: ty + 1 }]) {
      if (!inside.has(key(at.tx, at.ty))) beside.set(key(at.tx, at.ty), at);
    }
  }
  return [...beside.values()];
}

/** Fence pieces the best-fenced coop still needs before hens move in. Null with no coop standing. */
export function coopFencesLeft(placed: readonly PlacedEmpireBuilding[], beltFences: readonly Tile[]): number | null {
  const coops = placed.filter((building) => building.kind === "coop");
  if (coops.length === 0) return null;
  return Math.min(...coops.map((coop) => {
    const area = coop.area ?? "empire";
    const fences = new Set(area === "homestead" ? beltFences.map((piece) => key(piece.tx, piece.ty)) : []);
    for (const other of placed) if (other.kind === "fence" && (other.area ?? "empire") === area) fences.add(key(other.tx, other.ty));
    return Math.max(0, COOP_FENCE_COUNT - squaresBeside(coop).filter((at) => fences.has(key(at.tx, at.ty))).length);
  }));
}

function yardPiece(label: string, blurb: string, w: number, h: number, wood: number, gold: number, doorDx: number | null = null): EmpireBuildingDef {
  return {
    label, blurb, w, h, gold,
    materials: [{ item: "wood", quantity: wood }],
    doorDx,
    areas: ["homestead"],
    soldIn: ["homestead"],
  };
}

export function isCookingFire(kind: EmpireBuildingKind) {
  return kind === "campfire" || kind === "cooking-fire";
}

/** Free until there are prices for them. */
const YARD_DECOR_DEFS = Object.fromEntries(
  YARD_DECOR_KINDS.map((kind): [YardDecorKind, EmpireBuildingDef] => {
    const { label, w, h } = YARD_DECOR[kind];
    return [kind, { label, blurb: isCookingFire(kind) ? "Tap the fire to grill fish and make snacks." : "", w, h, gold: 0, materials: [], doorDx: null, areas: ["homestead"], soldIn: ["homestead"] }];
  }),
) as Record<YardDecorKind, EmpireBuildingDef>;

export const EMPIRE_BUILDINGS: Readonly<Record<EmpireBuildingKind, EmpireBuildingDef>> = {
  ...YARD_DECOR_DEFS,
  scarecrow: yardPiece("Scarecrow", "Field decoration in a straw hat.", 3, 2, 10, 100),
  // Keep the saved Log Shelter kind and footprint so existing owners can use their Workshop immediately.
  woodshed: {
    ...yardPiece("Workshop", "Build machines and upgrade tools at the workbench.", 4, 3, 24, 500, 2),
    materials: [{ item: "wood", quantity: 24 }, { item: "stone", quantity: 12 }],
  },
  stall: yardPiece("Market Stall", "Buy seeds here between plantings.", 5, 4, 30, 750, 2),
  tractor: yardPiece("Parked Tractor", "A vintage tractor for display.", 5, 3, 40, 1800),
  silo: yardPiece("Yard Silo", "Decorative tower. Build a working feed silo at the Workshop.", 7, 6, 80, 3500),
  coop: {
    label: "Chicken Coop",
    blurb: COOP_FENCE_HINT,
    gold: 2500,
    materials: [{ item: "wood", quantity: 25 }, { item: "straw", quantity: 12 }],
    w: 6,
    h: 3,
    doorDx: 3,
    areas: ["homestead", "empire"],
    soldIn: ["homestead", "empire"],
  },
  barn: {
    label: "Barn",
    blurb: "Check on your animals and tend the herd here.",
    gold: 6000,
    materials: [{ item: "wood", quantity: 60 }],
    w: 7,
    h: 6,
    doorDx: 3,
    areas: ["homestead", "empire"],
    soldIn: ["homestead"],
  },
  pen: {
    label: "Livestock Pen",
    blurb: "A big shelter, for looks. Animals still need a fence round them at night.",
    gold: 5000,
    materials: [{ item: "wood", quantity: 45 }],
    w: 10,
    h: 5,
    doorDx: 4,
    areas: ["homestead", "empire"],
    soldIn: ["homestead", "empire"],
  },
  greenhouse: {
    label: "Greenhouse",
    blurb: "For looks. The one you can plant in is built at the Workshop.",
    gold: 8000,
    materials: [{ item: "wood", quantity: 30 }],
    w: 5,
    h: 4,
    doorDx: 2,
    areas: ["homestead", "empire"],
    soldIn: [],
  },
  fence: {
    label: "Fence",
    blurb: "One piece. Four of them right against a coop let hens move in.",
    gold: 250,
    materials: [{ item: "wood", quantity: 4 }],
    w: 1,
    h: 1,
    doorDx: null,
    areas: ["homestead", "empire"],
    soldIn: ["empire"],
  },
  doghouse: {
    label: "Doghouse",
    blurb: "A little house, for looks.",
    gold: 1200,
    materials: [{ item: "wood", quantity: 12 }],
    w: 2,
    h: 2,
    doorDx: 0,
    areas: ["homestead", "empire"],
    soldIn: ["homestead", "empire"],
  },
};

export function isFree(kind: EmpireBuildingKind): boolean {
  const { gold, materials } = EMPIRE_BUILDINGS[kind];
  return gold === 0 && materials.length === 0;
}

export function yardIsFull(placed: readonly PlacedEmpireBuilding[]): boolean {
  return placed.filter((building) => isYardDecor(building.kind)).length >= YARD_DECOR_CAP;
}

/** A blanket on the grass is walked over. Everything else is solid. */
export function isWalkedOver(kind: EmpireBuildingKind): boolean {
  return isYardDecor(kind) && YARD_DECOR[kind].flat === true;
}

/** The Homestead has its own fence, bought with Wood from the bag, so the Gold one is sold only on the Far Field. */
export function isSoldIn(kind: EmpireBuildingKind, area: BuildingArea): boolean {
  return EMPIRE_BUILDINGS[kind].soldIn.includes(area);
}

export function isEmpireBuildingKind(value: string): value is EmpireBuildingKind {
  return (EMPIRE_BUILDING_KINDS as readonly string[]).includes(value);
}

export interface EmpireBuilding {
  id: string;
  kind: EmpireBuildingKind;
  /** Omitted by legacy Far Field snapshots; those rows are treated as `empire`. */
  area?: BuildingArea;
  tx: number | null;
  ty: number | null;
}

export interface EmpireSnapshot {
  wood: number;
  straw: number;
  wheat: number;
  workers: number;
  buildings: EmpireBuilding[];
}

export const EMPTY_EMPIRE: EmpireSnapshot = { wood: 0, straw: 0, wheat: 0, workers: 0, buildings: [] };

export interface PlacedEmpireBuilding extends EmpireBuilding {
  tx: number;
  ty: number;
}

export function isPlaced(building: EmpireBuilding): building is PlacedEmpireBuilding {
  return building.tx !== null && building.ty !== null;
}

export interface Tile {
  tx: number;
  ty: number;
}

const key = (tx: number, ty: number) => `${tx},${ty}`;

export function buildingTiles(kind: EmpireBuildingKind, tx: number, ty: number): Tile[] {
  const { w, h } = EMPIRE_BUILDINGS[kind];
  const tiles: Tile[] = [];
  for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) tiles.push({ tx: x, ty: y });
  return tiles;
}

export function doorTile(kind: EmpireBuildingKind, tx: number, ty: number): Tile | null {
  const def = EMPIRE_BUILDINGS[kind];
  return def.doorDx === null ? null : { tx: tx + def.doorDx, ty: ty + def.h };
}

export function fireAt(buildings: readonly PlacedEmpireBuilding[], tx: number, ty: number) {
  return buildings.find(b => b.area === "homestead" && isCookingFire(b.kind) &&
    ty === b.ty && tx >= b.tx && tx < b.tx + EMPIRE_BUILDINGS[b.kind].w);
}

/** Keep the interaction at the new door when a building moves. */
export function yardCounterAt(buildings: readonly PlacedEmpireBuilding[], tx: number, ty: number) {
  for (const building of buildings) {
    if (building.area !== "homestead") continue;
    const { kind } = building;
    if (kind !== "barn" && kind !== "woodshed" && kind !== "stall") continue;
    const { w, h } = EMPIRE_BUILDINGS[kind];
    if (tx < building.tx || ty < building.ty || tx >= building.tx + w || ty >= building.ty + h) continue;
    const door = doorTile(kind, building.tx, building.ty);
    if (door) return { id: building.id, tag: kind === "barn" ? "barn:yard" : kind === "woodshed" ? "workshop:yard" : "seeds:yard", door };
  }
  return null;
}

type PlacementMap = {
  width: number;
  height: number;
  tile: number;
  blocked: Set<string>;
  /** Squares under the picture of a shed, windmill or cart, which stands taller than the squares it blocks. */
  covered: Set<string>;
  keepClear: Set<string>;
  spawn: Tile;
};

interface MapProp {
  readonly x: number;
  readonly y: number;
  readonly ax: number;
  readonly ay: number;
  readonly w: number;
  readonly h: number;
  readonly blocks: readonly number[][];
  /** Trees and bushes sway. They may stand in front of a building. */
  readonly sway?: unknown;
}

const PLACEMENT_MAPS = (() => {
  const map = (area: { width: number; height: number; tile: number; blocked: readonly number[][]; props: readonly MapProp[]; exits: readonly { x: number; y: number; w: number; h: number }[]; spawn: { x: number; y: number } }): PlacementMap => {
    const blocked = new Set<string>();
    for (const [tx, ty] of area.blocked) blocked.add(key(tx, ty));
    for (const prop of area.props) for (const [tx, ty] of prop.blocks) blocked.add(key(tx, ty));
    const covered = new Set<string>();
    for (const prop of area.props) {
      if (prop.sway || prop.blocks.length === 0) continue;
      const left = prop.x - prop.ax;
      const top = prop.y - prop.ay;
      // A square counts once the picture passes its middle.
      const first = (at: number) => Math.ceil(at / area.tile - 0.5);
      for (let ty = first(top); ty < first(top + prop.h); ty++) {
        for (let tx = first(left); tx < first(left + prop.w); tx++) covered.add(key(tx, ty));
      }
    }
    const keepClear = new Set<string>();
    if (area === empireArea) {
      for (const tree of FAR_FIELD_TIMBER) blocked.add(key(tree.tx, tree.ty));
      for (const [x0,x1,y0,y1] of [[34,43,17,20],[35,45,28,30]]) {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keepClear.add(key(x,y));
      }
    }
    const { tile } = area;
    const around = (x0: number, y0: number, x1: number, y1: number) => {
    for (let ty = Math.floor(y0 / tile) - 1; ty <= Math.floor((y1 - 1) / tile) + 1; ty++) {
      for (let tx = Math.floor(x0 / tile) - 1; tx <= Math.floor((x1 - 1) / tile) + 1; tx++) keepClear.add(key(tx, ty));
    }
    };
    for (const exit of area.exits) around(exit.x, exit.y, exit.x + exit.w, exit.y + exit.h);
    around(area.spawn.x - tile / 2, area.spawn.y - tile / 2, area.spawn.x + tile / 2, area.spawn.y + tile / 2);
    const spawn: Tile = { tx: Math.floor(area.spawn.x / tile), ty: Math.floor(area.spawn.y / tile) };
    return { width: area.width, height: area.height, tile, blocked, covered, keepClear, spawn };
  };
  return { homestead: map(homesteadArea), empire: map(empireArea) };
})();

export const EMPIRE_MAP = PLACEMENT_MAPS.empire;

export function mapForArea(area: BuildingArea) {
  return PLACEMENT_MAPS[area];
}

/**
 * The server checks the placement rules against the layout it read, then hands this to the database, which refuses
 * the write if the layout has changed since (place_empire_building's 'stale').
 */
export function layoutFingerprint(buildings: readonly EmpireBuilding[]): string {
  return buildings
    .filter(isPlaced)
    .map((b) => ({ id: b.id, at: `${b.id}:${b.area ? `${b.area}:` : ""}${b.tx}:${b.ty}` }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((b) => b.at)
    .join(",");
}

type PlacementProblem = "edge" | "blocked" | "bridge" | "bed" | "overlap" | "door" | "path" | "grass" | "unowned" | "full";

export const PLACEMENT_MESSAGES: Readonly<Record<PlacementProblem, string>> = {
  edge: "It doesn't fit there.",
  blocked: "Something's in the way.",
  bridge: "Keep the way through here clear.",
  bed: "Something is standing there. Clear it first.",
  overlap: "Something else is standing there.",
  door: "Leave room in front of the door.",
  path: "That would block a door or you in.",
  grass: "That goes on clear ground.",
  unowned: "This ground isn't yours yet.",
  full: `That's as many trees and yard pieces as one farm can hold (${YARD_DECOR_CAP}).`,
};

/**
 * `placed` is everything already standing; `movingId` is the building being moved, which doesn't get in its own
 * way.
 */
export function placementProblemForArea(
  area: BuildingArea,
  kind: EmpireBuildingKind,
  tx: number,
  ty: number,
  placed: readonly PlacedEmpireBuilding[],
  movingId: string | null = null,
  alsoReach: readonly Tile[] = [],
  beds: ReadonlySet<string> = new Set(),
  offLimits: ReadonlySet<string> = new Set(),
): PlacementProblem | null {
  const { width, height, blocked, covered, keepClear, spawn } = mapForArea(area);
  const def = EMPIRE_BUILDINGS[kind];
  if (!def.areas.includes(area)) return "blocked";
  const others = placed.filter((building) => (building.area ?? "empire") === area && building.id !== movingId);
  if (isYardDecor(kind) && yardIsFull(others)) return "full";
  const taken = new Set<string>();
  for (const other of others) for (const t of buildingTiles(other.kind, other.tx, other.ty)) taken.add(key(t.tx, t.ty));

  const tiles = buildingTiles(kind, tx, ty);
  const door = doorTile(kind, tx, ty);
  if (tiles.some((t) => t.tx < 0 || t.ty < 0 || t.tx >= width || t.ty >= height)) return "edge";
  if (door && door.ty >= height) return "edge";
  if (tiles.some((t) => keepClear.has(key(t.tx, t.ty)))) return "bridge";
  if (tiles.some((t) => blocked.has(key(t.tx, t.ty)))) return "blocked";
  if (area === "homestead" && tiles.some((t) => !isHomesteadGrass(t.tx, t.ty))) return "grass";
  if (tiles.some((t) => covered.has(key(t.tx, t.ty)))) return "blocked";
  if (tiles.some((t) => offLimits.has(key(t.tx, t.ty)))) return "unowned";
  if (tiles.some((t) => beds.has(key(t.tx, t.ty)))) return "bed";
  if (tiles.some((t) => taken.has(key(t.tx, t.ty)))) return "overlap";
  if (door && (beds.has(key(door.tx, door.ty)) || blocked.has(key(door.tx, door.ty)) || covered.has(key(door.tx, door.ty)) || taken.has(key(door.tx, door.ty)))) return "door";

  if (isWalkedOver(kind)) return null;
  const solid = new Set(tiles.map((t) => key(t.tx, t.ty)));
  for (const other of others) if (!isWalkedOver(other.kind)) for (const t of buildingTiles(other.kind, other.tx, other.ty)) solid.add(key(t.tx, t.ty));
  const reached = new Set<string>([key(spawn.tx, spawn.ty)]);
  const queue: Tile[] = [spawn];
  for (let head = 0; head < queue.length; head++) {
    const { tx: x, ty: y } = queue[head];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      const k = key(nx, ny);
      if (nx < 0 || ny < 0 || nx >= width || ny >= height || reached.has(k) || blocked.has(k) || solid.has(k)) continue;
      reached.add(k);
      queue.push({ tx: nx, ty: ny });
    }
  }
  const doors = [door, ...others.map((other) => doorTile(other.kind, other.tx, other.ty))].filter((d) => d !== null);
  if ([...doors, ...alsoReach].some((d) => !reached.has(key(d.tx, d.ty)))) return "path";
  return null;
}

export function placementProblem(
  kind: EmpireBuildingKind,
  tx: number,
  ty: number,
  placed: readonly PlacedEmpireBuilding[],
  movingId: string | null = null,
  alsoReach: readonly Tile[] = [],
  beds: ReadonlySet<string> = new Set(),
  offLimits: ReadonlySet<string> = new Set(),
): PlacementProblem | null {
  return placementProblemForArea("empire", kind, tx, ty, placed, movingId, alsoReach, beds, offLimits);
}
