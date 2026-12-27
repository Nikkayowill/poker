import { distanceToWall, wallBounds } from "./geometry";
import type { Arena, Vec, Wall } from "./types";

export interface NavGrid {
  cols: number;
  rows: number;
  blocked: Uint8Array;
}

export const CELL = 20;
const CLEARANCE = 18;

function buildNavGrid(arena: Arena, walls: readonly Wall[]): NavGrid {
  const cols = Math.ceil(arena.width / CELL);
  const rows = Math.ceil(arena.height / CELL);
  const blocked = new Uint8Array(cols * rows);
  const bounds = walls.map(wallBounds);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const cx = (col + 0.5) * CELL;
      const cy = (row + 0.5) * CELL;
      const near = walls.some((wall, i) => {
        const b = bounds[i];
        if (cx < b.x - CLEARANCE || cx > b.x + b.w + CLEARANCE || cy < b.y - CLEARANCE || cy > b.y + b.h + CLEARANCE) return false;
        return distanceToWall(cx, cy, wall) < CLEARANCE;
      });
      if (near) blocked[row * cols + col] = 1;
    }
  }
  return { cols, rows, blocked };
}

const gridCache = new WeakMap<readonly Wall[], NavGrid>();

/** Cached by the wall list's identity, so opening a door builds it once. */
export function navGridFor(arena: Arena, walls: readonly Wall[] = arena.walls): NavGrid {
  let grid = gridCache.get(walls);
  if (!grid) {
    grid = buildNavGrid(arena, walls);
    gridCache.set(walls, grid);
  }
  return grid;
}

export function cellOf(grid: NavGrid, p: Vec): number {
  const col = Math.max(0, Math.min(grid.cols - 1, Math.floor(p.x / CELL)));
  const row = Math.max(0, Math.min(grid.rows - 1, Math.floor(p.y / CELL)));
  return row * grid.cols + col;
}

export function nearestOpen(grid: NavGrid, index: number): number | null {
  if (!grid.blocked[index]) return index;
  const col0 = index % grid.cols;
  const row0 = Math.floor(index / grid.cols);
  for (let radius = 1; radius <= 4; radius += 1) {
    let best: number | null = null;
    let bestDist = Infinity;
    for (let dr = -radius; dr <= radius; dr += 1) {
      for (let dc = -radius; dc <= radius; dc += 1) {
        const col = col0 + dc;
        const row = row0 + dr;
        if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) continue;
        const candidate = row * grid.cols + col;
        const dist = Math.hypot(dc, dr);
        if (!grid.blocked[candidate] && dist < bestDist) {
          best = candidate;
          bestDist = dist;
        }
      }
    }
    if (best !== null) return best;
  }
  return null;
}
