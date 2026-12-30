/** Fences the player builds on the Homestead. A piece gives all its Wood back when pulled up. */

import { coopFencesLeft, isPlaced, squaresBeside, type EmpireBuilding } from "./empire-buildings";
import { isHomesteadHoeableMapTile } from "./hoeable";

export const FENCE_WOOD_COST = 2;

export const FENCE_CAP = 240;

export interface FencePiece {
  readonly tx: number;
  readonly ty: number;
}

export function fenceKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function isFenceableMapTile(tx: number, ty: number): boolean {
  return isHomesteadHoeableMapTile(tx, ty);
}

/** Nothing draws downward: the piece below draws its own rail up, so a join is never drawn twice. */
const FENCE_JOIN_NORTH = 1;
const FENCE_JOIN_EAST = 2;
const FENCE_JOIN_WEST = 4;

export function fenceFrame(pieces: ReadonlySet<string>, tx: number, ty: number): number {
  return (
    (pieces.has(fenceKey(tx, ty - 1)) ? FENCE_JOIN_NORTH : 0) |
    (pieces.has(fenceKey(tx + 1, ty)) ? FENCE_JOIN_EAST : 0) |
    (pieces.has(fenceKey(tx - 1, ty)) ? FENCE_JOIN_WEST : 0)
  );
}

export const FENCE_NEEDS_WOOD = `A fence piece takes ${FENCE_WOOD_COST} Wood.`;
export const FENCE_FULL = `That's as much fence as one farm can stand (${FENCE_CAP} pieces).`;
export const FENCE_NOT_HERE = "Fences go on clear ground.";

/** What a farm still has to do before a hen can move in, or null. The shop says it before you pay and the server says it after. */
export function henHomeMissing(buildings: readonly EmpireBuilding[], beltFences: readonly { tx: number; ty: number }[]): string | null {
  const left = coopFencesLeft(buildings.filter(isPlaced), beltFences);
  if (left === null) {
    return "Hens need a Chicken Coop. On the farm, hold the button in the corner, tap Bag, then Build & arrange.";
  }
  if (left === 0) return null;
  return `Your Chicken Coop needs ${left} ${left === 1 ? "piece" : "pieces"} of fence right against its sides. Fence is in your Bag, ${FENCE_WOOD_COST} Wood a piece.`;
}

/** Clear squares where a fence would count toward a Homestead coop that still needs some. */
export function coopFenceSquares(buildings: readonly EmpireBuilding[], beltFences: readonly FencePiece[], blocked: ReadonlySet<string>): FencePiece[] {
  const placed = buildings.filter(isPlaced);
  if (!coopFencesLeft(placed, beltFences)) return [];
  return placed
    .filter((building) => building.kind === "coop" && building.area === "homestead")
    .flatMap(squaresBeside)
    .filter(({ tx, ty }) => isFenceableMapTile(tx, ty) && !blocked.has(fenceKey(tx, ty)));
}
