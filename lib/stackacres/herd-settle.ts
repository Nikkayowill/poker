/**
 * Where a round-up ends: each animal takes the nearest free square to where it
 * is standing.
 *
 * The browser works the squares out so the herd settles the instant the player
 * says so; the server checks every one of them again (`settleStackAcresHerd` in
 * lib/server/stackacres-service.ts), by the rules a single placement has always
 * had (./herd.ts). Pure, so both sides and the tests read one answer.
 *
 * GOLD: none. Settling moves animals and counts as looking in on each one, which
 * is free and once a day per animal (./barn.ts), the same as tapping them all.
 */

import { herdKey } from "./herd";

export interface HerdMove {
  unitId: string;
  /** Map square in the area the herd is in, not the shared Far Field offset. */
  tx: number;
  ty: number;
}

export interface SettlingAnimal {
  id: string;
  x: number;
  y: number;
}

/** How far from its feet, in squares, an animal will take a square. */
export const SETTLE_REACH = 4;

/** The most animals one request settles: every pen on the farm, full. */
export const SETTLE_MAX = 40;

/**
 * A square each, nearest first. `free` says whether an animal may stand on a
 * square, before the others being settled; `reaches` whether it can walk there
 * from where it is, so nobody is settled through a fence. An animal with nothing
 * in reach is left out and goes back to where it was.
 */
export function settleSquares(
  animals: readonly SettlingAnimal[],
  tile: number,
  free: (tx: number, ty: number) => boolean,
  reaches: (animal: SettlingAnimal, tx: number, ty: number) => boolean = () => true,
): HerdMove[] {
  const options: { id: string; tx: number; ty: number; d: number }[] = [];
  for (const animal of animals) {
    const cx = Math.floor(animal.x / tile);
    // Drawn standing on its bottom edge, so its feet are a hair inside the square it is on.
    const cy = Math.floor((animal.y - 1) / tile);
    for (let dy = -SETTLE_REACH; dy <= SETTLE_REACH; dy++) {
      for (let dx = -SETTLE_REACH; dx <= SETTLE_REACH; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx < 0 || ty < 0 || !free(tx, ty) || !reaches(animal, tx, ty)) continue;
        const d = Math.hypot((tx + 0.5) * tile - animal.x, (ty + 1) * tile - 2 - animal.y);
        options.push({ id: animal.id, tx, ty, d });
      }
    }
  }
  options.sort((a, b) => a.d - b.d || a.id.localeCompare(b.id) || a.ty - b.ty || a.tx - b.tx);
  const placed = new Set<string>();
  const taken = new Set<string>();
  const moves: HerdMove[] = [];
  for (const option of options) {
    const key = herdKey(option.tx, option.ty);
    if (placed.has(option.id) || taken.has(key)) continue;
    placed.add(option.id);
    taken.add(key);
    moves.push({ unitId: option.id, tx: option.tx, ty: option.ty });
  }
  return moves;
}
