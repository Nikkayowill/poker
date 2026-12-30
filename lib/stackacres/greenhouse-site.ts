/** Where a farm's Greenhouse stands, and where it may. The chosen square is stored with the Greenhouse. */

import { isHomesteadHoeableMapTile, isWildMapTile } from "./hoeable";

export const GREENHOUSE_TILES_WIDE = 5;
export const GREENHOUSE_TILES_DEEP = 4;

export interface GreenhouseSite {
  readonly tx: number;
  readonly ty: number;
}

export function greenhouseSiteKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function greenhouseSquares(site: GreenhouseSite): { tx: number; ty: number }[] {
  const squares: { tx: number; ty: number }[] = [];
  for (let ty = site.ty; ty < site.ty + GREENHOUSE_TILES_DEEP; ty++) {
    for (let tx = site.tx; tx < site.tx + GREENHOUSE_TILES_WIDE; tx++) squares.push({ tx, ty });
  }
  return squares;
}

export function greenhouseDoor(site: GreenhouseSite): { tx: number; ty: number } {
  return { tx: site.tx + Math.floor(GREENHOUSE_TILES_WIDE / 2), ty: site.ty + GREENHOUSE_TILES_DEEP };
}

export function greenhouseCovers(site: GreenhouseSite | null, tx: number, ty: number): boolean {
  if (!site) return false;
  return tx >= site.tx && tx < site.tx + GREENHOUSE_TILES_WIDE && ty >= site.ty && ty < site.ty + GREENHOUSE_TILES_DEEP;
}

export function greenhouseFront(site: GreenhouseSite, tile = 16): { x: number; y: number } {
  return { x: (site.tx + GREENHOUSE_TILES_WIDE / 2) * tile, y: (site.ty + GREENHOUSE_TILES_DEEP) * tile };
}

export function greenhousePoint(site: GreenhouseSite, dx: number, dy: number, tile = 16): { x: number; y: number } {
  return { x: site.tx * tile + dx, y: site.ty * tile + dy };
}

type GreenhouseProblem = "debris" | "ground" | "building" | "bed" | "fence" | "animal" | "farmer" | "door";

export const GREENHOUSE_PROBLEM_MESSAGES: Readonly<Record<GreenhouseProblem, string>> = {
  debris: "Clear that ground first.",
  ground: "The Greenhouse goes on clear ground in the yard.",
  building: "Something you placed is in the way.",
  bed: "There's a bed in the way.",
  fence: "There's a fence in the way.",
  animal: "An animal is standing there.",
  farmer: "Step out of the way first.",
  door: "Leave the square in front of the door open.",
};

export interface GreenhouseGround {
  readonly debris?: ReadonlySet<string>;
  readonly beds: ReadonlySet<string>;
  readonly fences: ReadonlySet<string>;
  readonly animals: ReadonlySet<string>;
  readonly buildings: ReadonlySet<string>;
}

function isYardGrass(tx: number, ty: number): boolean {
  return Number.isInteger(tx) && Number.isInteger(ty) && isHomesteadHoeableMapTile(tx, ty) && !isWildMapTile(tx, ty);
}

export function greenhousePlacementProblem(
  site: GreenhouseSite,
  ground: GreenhouseGround,
  standing: readonly { tx: number; ty: number }[] = [],
): GreenhouseProblem | null {
  if (!Number.isInteger(site.tx) || !Number.isInteger(site.ty)) return "ground";
  const squares = greenhouseSquares(site);
  if (squares.some(({ tx, ty }) => !isYardGrass(tx, ty))) return "ground";
  const keys = squares.map(({ tx, ty }) => greenhouseSiteKey(tx, ty));
  if (keys.some((key) => ground.debris?.has(key))) return "debris";
  if (keys.some((key) => ground.buildings.has(key))) return "building";
  if (keys.some((key) => ground.beds.has(key))) return "bed";
  if (keys.some((key) => ground.fences.has(key))) return "fence";
  if (keys.some((key) => ground.animals.has(key))) return "animal";
  if (standing.some(({ tx, ty }) => greenhouseCovers(site, tx, ty))) return "farmer";
  const door = greenhouseDoor(site);
  if (ground.debris?.has(greenhouseSiteKey(door.tx, door.ty))) return "debris";
  if (!isYardGrass(door.tx, door.ty) || ground.fences.has(greenhouseSiteKey(door.tx, door.ty))) return "door";
  return null;
}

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

export function greenhouseSiteFromRow(row: unknown): GreenhouseSite | null {
  if (row === null || row === undefined) return null;
  const { tx, ty } = row as { tx?: unknown; ty?: unknown };
  const site = { tx: Number(tx), ty: Number(ty) };
  if (!Number.isInteger(site.tx) || !Number.isInteger(site.ty)) throw new Error("The Greenhouse row has no square.");
  return site;
}
