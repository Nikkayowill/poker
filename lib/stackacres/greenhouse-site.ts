/**
 * Where a farm's Greenhouse stands, and where it may.
 *
 * The map used to come with a stone footing for it. Now the player puts it down on open yard grass
 * when they can pay for it (./greenhouse.ts), and the square they choose is stored with the
 * Greenhouse. One per farm, and it stays where it was put.
 *
 * It covers a 5 by 4 block of Homestead map squares, the same 16-unit squares the farmer walks.
 * The door is in the middle of the bottom row, and the square in front of it has to stay open.
 *
 * Pure: the server checks a spot with this and the browser paints the green or red ghost with it.
 */

import { isHomesteadHoeableMapTile, isWildMapTile } from "./hoeable";

/** The Greenhouse's plan, in map squares. */
export const GREENHOUSE_TILES_WIDE = 5;
export const GREENHOUSE_TILES_DEEP = 4;

/** The top-left map square of the plan. */
export interface GreenhouseSite {
  readonly tx: number;
  readonly ty: number;
}

export function greenhouseSiteKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

/** Every map square the Greenhouse stands on. */
export function greenhouseSquares(site: GreenhouseSite): { tx: number; ty: number }[] {
  const squares: { tx: number; ty: number }[] = [];
  for (let ty = site.ty; ty < site.ty + GREENHOUSE_TILES_DEEP; ty++) {
    for (let tx = site.tx; tx < site.tx + GREENHOUSE_TILES_WIDE; tx++) squares.push({ tx, ty });
  }
  return squares;
}

/** The square in front of the door, just below the plan. */
export function greenhouseDoor(site: GreenhouseSite): { tx: number; ty: number } {
  return { tx: site.tx + Math.floor(GREENHOUSE_TILES_WIDE / 2), ty: site.ty + GREENHOUSE_TILES_DEEP };
}

/** Whether the Greenhouse stands on this map square. */
export function greenhouseCovers(site: GreenhouseSite | null, tx: number, ty: number): boolean {
  if (!site) return false;
  return tx >= site.tx && tx < site.tx + GREENHOUSE_TILES_WIDE && ty >= site.ty && ty < site.ty + GREENHOUSE_TILES_DEEP;
}

/** Where its front corner meets the ground, in map units: the middle of the plan's bottom edge. */
export function greenhouseFront(site: GreenhouseSite, tile = 16): { x: number; y: number } {
  return { x: (site.tx + GREENHOUSE_TILES_WIDE / 2) * tile, y: (site.ty + GREENHOUSE_TILES_DEEP) * tile };
}

/** A spot given as an offset from the plan's top-left corner, in map units. */
export function greenhousePoint(site: GreenhouseSite, dx: number, dy: number, tile = 16): { x: number; y: number } {
  return { x: site.tx * tile + dx, y: site.ty * tile + dy };
}

export type GreenhouseProblem = "ground" | "building" | "bed" | "fence" | "animal" | "farmer" | "door";

export const GREENHOUSE_PROBLEM_MESSAGES: Readonly<Record<GreenhouseProblem, string>> = {
  ground: "The Greenhouse goes on open grass in the yard.",
  building: "A building is in the way.",
  bed: "There's a bed in the way.",
  fence: "There's a fence in the way.",
  animal: "An animal is standing there.",
  farmer: "Step out of the way first.",
  door: "Leave the square in front of the door open.",
};

/** What already stands on the yard, as `greenhouseSiteKey` sets of map squares. */
export interface GreenhouseGround {
  readonly beds: ReadonlySet<string>;
  readonly fences: ReadonlySet<string>;
  /** Every animal's and dog's square. */
  readonly animals: ReadonlySet<string>;
  /** Every square a placed building covers (./building-ground.ts). */
  readonly buildings: ReadonlySet<string>;
}

/** Open yard grass: grass with nothing standing on it, and not the wild land beyond the yard. */
function isYardGrass(tx: number, ty: number): boolean {
  return Number.isInteger(tx) && Number.isInteger(ty) && isHomesteadHoeableMapTile(tx, ty) && !isWildMapTile(tx, ty);
}

/**
 * Why the Greenhouse may not stand at `site`, or null when it may. `standing` is any square a person is on,
 * which only the browser knows.
 */
export function greenhousePlacementProblem(
  site: GreenhouseSite,
  ground: GreenhouseGround,
  standing: readonly { tx: number; ty: number }[] = [],
): GreenhouseProblem | null {
  if (!Number.isInteger(site.tx) || !Number.isInteger(site.ty)) return "ground";
  const squares = greenhouseSquares(site);
  if (squares.some(({ tx, ty }) => !isYardGrass(tx, ty))) return "ground";
  const keys = squares.map(({ tx, ty }) => greenhouseSiteKey(tx, ty));
  if (keys.some((key) => ground.buildings.has(key))) return "building";
  if (keys.some((key) => ground.beds.has(key))) return "bed";
  if (keys.some((key) => ground.fences.has(key))) return "fence";
  if (keys.some((key) => ground.animals.has(key))) return "animal";
  if (standing.some(({ tx, ty }) => greenhouseCovers(site, tx, ty))) return "farmer";
  const door = greenhouseDoor(site);
  if (!isYardGrass(door.tx, door.ty) || ground.fences.has(greenhouseSiteKey(door.tx, door.ty))) return "door";
  return null;
}

/** The first spot the Greenhouse may stand at, going outward from `want`, or null when there is none. */
export function nearestGreenhouseSite(
  want: GreenhouseSite,
  ground: GreenhouseGround,
  standing: readonly { tx: number; ty: number }[] = [],
  reach = 30,
): GreenhouseSite | null {
  for (let r = 0; r <= reach; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const site = { tx: want.tx + dx, ty: want.ty + dy };
        if (greenhousePlacementProblem(site, ground, standing) === null) return site;
      }
    }
  }
  return null;
}

/** The site stored with a Greenhouse row, or null when the farm has no row. */
export function greenhouseSiteFromRow(row: unknown): GreenhouseSite | null {
  if (row === null || row === undefined) return null;
  const { tx, ty } = row as { tx?: unknown; ty?: unknown };
  const site = { tx: Number(tx), ty: Number(ty) };
  if (!Number.isInteger(site.tx) || !Number.isInteger(site.ty)) throw new Error("The Greenhouse row has no square.");
  return site;
}
