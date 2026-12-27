/** Cobblestone paths the player lays. */

import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { isHoeableMapTile } from "./hoeable";

export const PATH_STONE_COST = 1;

export const PATH_CAP = 400;

export interface PathPiece {
  readonly tx: number;
  readonly ty: number;
}

export function pathKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function isPathableMapTile(tx: number, ty: number): boolean {
  return isHoeableMapTile(tx, ty);
}

export const PATH_JOIN_NORTH = 1;
export const PATH_JOIN_EAST = 2;
export const PATH_JOIN_SOUTH = 4;
export const PATH_JOIN_WEST = 8;

export function pathFrame(pieces: ReadonlySet<string>, tx: number, ty: number): number {
  return (
    (pieces.has(pathKey(tx, ty - 1)) ? PATH_JOIN_NORTH : 0) |
    (pieces.has(pathKey(tx + 1, ty)) ? PATH_JOIN_EAST : 0) |
    (pieces.has(pathKey(tx, ty + 1)) ? PATH_JOIN_SOUTH : 0) |
    (pieces.has(pathKey(tx - 1, ty)) ? PATH_JOIN_WEST : 0)
  );
}

export function farFieldPathKeys(pieces: readonly PathPiece[]): Set<string> {
  const keys = new Set<string>();
  for (const { tx, ty } of pieces) if (tx >= FAR_FIELD_MAP_X) keys.add(`${tx - FAR_FIELD_MAP_X},${ty}`);
  return keys;
}

export const PATH_NEEDS_STONE = `A path piece takes ${PATH_STONE_COST} Stone.`;
export const PATH_FULL = `That's as much path as one farm can lay (${PATH_CAP} pieces).`;
export const PATH_NOT_HERE = "Paths go on open grass.";
export const PATH_IN_THE_WAY = "A path is in the way.";
