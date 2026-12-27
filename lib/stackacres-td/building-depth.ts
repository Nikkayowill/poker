/** Where each strip of a building's picture sorts against the people walking past it. */

import { BODY_POINTS } from "./see-through";

export const BODY_HALF_WIDTH = Math.max(...BODY_POINTS.map((point) => Math.abs(point.x)));

export interface DepthStrip {
  readonly x0: number;
  readonly x1: number;
  readonly depth: number;
}

export interface BuildingDepthInput {
  readonly left: number;
  readonly right: number;
  readonly baseY: number;
  readonly blocks: readonly (readonly [number, number])[];
  readonly tile: number;
  readonly backY?: number;
}

export function depthStrips({ left, right, baseY, blocks, tile, backY }: BuildingDepthInput): DepthStrip[] {
  const first = Math.floor(left);
  const last = Math.ceil(right);
  if (blocks.length === 0 || last <= first) return [{ x0: first, x1: last, depth: baseY }];

  const lowestRow = new Map<number, number>();
  let top = Infinity;
  for (const [tx, ty] of blocks) {
    lowestRow.set(tx, Math.max(lowestRow.get(tx) ?? -Infinity, ty));
    top = Math.min(top, ty);
  }
  const back = Math.min(baseY, backY ?? top * tile);
  const front = (column: number): number => {
    const row = lowestRow.get(column);
    return row === undefined ? back : Math.min(baseY, (row + 1) * tile);
  };
  const depthAt = (x: number): number => {
    let depth = Infinity;
    for (let column = Math.floor((x - BODY_HALF_WIDTH) / tile); column <= Math.floor((x + BODY_HALF_WIDTH) / tile); column += 1) {
      depth = Math.min(depth, front(column));
    }
    return depth;
  };

  const strips: DepthStrip[] = [];
  for (let x = first; x < last; x += 1) {
    const depth = depthAt(x + 0.5);
    const previous = strips[strips.length - 1];
    if (previous && previous.depth === depth) strips[strips.length - 1] = { ...previous, x1: x + 1 };
    else strips.push({ x0: x, x1: x + 1, depth });
  }
  return strips;
}
