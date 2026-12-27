/**
 * Casting from the water's edge on the Homestead: he does not have to be on the dock, any dry ground with water a
 * step away in any of the four directions will do.
 */

import { CAST_MIN_REACH, CAST_MAX_REACH, CAST_SIDES, FLOAT_DY, type CastSide } from "./fishing-cast";

type Point = { x: number; y: number };

export interface Shore {
  side: CastSide;
  near: number;
  far: number;
}

const SHORE_GAP = 20;
const MIN_WATER = 12;
const STEP = 4;
const SHORE_SEARCH_TILES = 5;

const SIDE_VECTOR: Readonly<Record<CastSide, readonly [number, number]>> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

export function shoreInDirection(isWater: (x: number, y: number) => boolean, at: Point, side: CastSide): Shore | null {
  const [dx, dy] = SIDE_VECTOR[side];
  const y = at.y + FLOAT_DY;
  let near = -1;
  for (let d = 0; d <= SHORE_GAP; d += STEP) {
    if (isWater(at.x + dx * d, y + dy * d)) {
      near = d;
      break;
    }
  }
  if (near < 0) return null;
  let far = near;
  for (let d = near + STEP; d <= near + CAST_MAX_REACH; d += STEP) {
    if (!isWater(at.x + dx * d, y + dy * d)) break;
    far = d;
  }
  return far - near >= MIN_WATER ? { side, near, far } : null;
}

export function shoreAt(isWater: (x: number, y: number) => boolean, at: Point, prefer: CastSide = "left"): Shore | null {
  let best: Shore | null = null;
  for (const side of [prefer, ...CAST_SIDES.filter((each) => each !== prefer)]) {
    const shore = shoreInDirection(isWater, at, side);
    if (shore && (!best || shore.near < best.near)) best = shore;
  }
  return best;
}

export function shoreReach(shore: Shore, usual: number): number {
  const highest = shore.far - 4;
  const lowest = Math.min(highest, Math.max(CAST_MIN_REACH, shore.near + MIN_WATER / 2));
  return Math.min(highest, Math.max(lowest, usual));
}

export function nearestShoreSpot(
  from: Point,
  tile: number,
  isOpen: (tx: number, ty: number) => boolean,
  isWater: (x: number, y: number) => boolean,
): Point | null {
  const fx = Math.floor(from.x / tile);
  const fy = Math.floor(from.y / tile);
  let best: Point | null = null;
  let bestDistance = Infinity;
  for (let ty = fy - SHORE_SEARCH_TILES; ty <= fy + SHORE_SEARCH_TILES; ty++) {
    for (let tx = fx - SHORE_SEARCH_TILES; tx <= fx + SHORE_SEARCH_TILES; tx++) {
      if (!isOpen(tx, ty)) continue;
      const spot = { x: tx * tile + tile / 2, y: ty * tile + tile / 2 };
      if (!shoreAt(isWater, spot)) continue;
      const distance = Math.hypot(spot.x - from.x, spot.y - from.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = spot;
      }
    }
  }
  return best;
}
