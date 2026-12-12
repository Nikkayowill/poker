/**
 * Cobblestone paths the player lays.
 *
 * A path is a piece of flooring: one square at a time, with the Cobblestone on the bag page. It goes on the
 * ground the hoe could break, on the Homestead or the Far Field, and each piece takes one Stone, which it gives
 * back when it is picked up. Walking over it is free. It never blocks anyone, which is the point of a path.
 *
 * A square holds one thing: a path can't go on a bed, a fence piece, a sprinkler or under a building, and none
 * of those can go on a path.
 *
 * GOLD: none. Paths take Stone and return Stone; no Gold enters or leaves.
 *
 * Squares are map tiles of the shared plane (./hoeable.ts), the same squares fences use. Pure: the server and
 * the scene both import this.
 */

import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { isHoeableMapTile } from "./hoeable";

/** Stone one piece takes, and gives back when it comes up. */
export const PATH_STONE_COST = 1;

/** How many pieces one farm may lay. Mirrors `place_homestead_path`'s own cap argument. */
export const PATH_CAP = 400;

export interface PathPiece {
  readonly tx: number;
  readonly ty: number;
}

export function pathKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

/** Whether a piece may go on this map square, before beds and what the farm already has. */
export function isPathableMapTile(tx: number, ty: number): boolean {
  return isHoeableMapTile(tx, ty);
}

/**
 * Which picture a piece is drawn with: one bit per neighbour it joins, so a run of pieces reads as one path with
 * its edges only where the path ends.
 */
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

/** The Far Field squares (as "x,y" keys from its own top left) that carry a path piece. */
export function farFieldPathKeys(pieces: readonly PathPiece[]): Set<string> {
  const keys = new Set<string>();
  for (const { tx, ty } of pieces) if (tx >= FAR_FIELD_MAP_X) keys.add(`${tx - FAR_FIELD_MAP_X},${ty}`);
  return keys;
}

export const PATH_NEEDS_STONE = `A path piece takes ${PATH_STONE_COST} Stone.`;
export const PATH_FULL = `That's as much path as one farm can lay (${PATH_CAP} pieces).`;
export const PATH_NOT_HERE = "Paths go on open grass.";
export const PATH_IN_THE_WAY = "A path is in the way.";
