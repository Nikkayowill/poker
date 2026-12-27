import { CELL, cellOf, nearestOpen, type NavGrid } from "./pathfinding";
import type { Vec } from "./types";

/** Walking distance to the nearest player, built once and read by every zombie, so a crowd costs the same to steer as one. */
export interface FlowField {
  grid: NavGrid;
  dist: Float32Array;
}

const STEPS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** Every open cell one step away. */
function eachNeighbour(grid: NavGrid, index: number, visit: (next: number, cost: number) => void): void {
  const { cols, rows, blocked } = grid;
  const col = index % cols;
  const row = (index - col) / cols;
  for (const [dc, dr, cost] of STEPS) {
    const nc = col + dc;
    const nr = row + dr;
    if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || blocked[nr * cols + nc]) continue;
    // A diagonal may not cut the corner of a wall.
    if (dc !== 0 && dr !== 0 && (blocked[row * cols + nc] || blocked[nr * cols + col])) continue;
    visit(nr * cols + nc, cost);
  }
}

export function buildFlow(grid: NavGrid, goals: readonly Vec[], into?: FlowField): FlowField {
  const size = grid.cols * grid.rows;
  const dist = into && into.dist.length === size ? into.dist : new Float32Array(size);
  dist.fill(Infinity);
  const starts: number[] = [];
  for (const goal of goals) {
    const start = nearestOpen(grid, cellOf(grid, goal));
    if (start !== null && !starts.includes(start)) starts.push(start);
  }
  const field: FlowField = { grid, dist };
  if (starts.length === 0) return field;

  const queue = new Int32Array(size + 1);
  const queued = new Uint8Array(size);
  let head = 0;
  let tail = 0;
  for (const start of starts) {
    dist[start] = 0;
    queue[tail++] = start;
    queued[start] = 1;
  }
  while (head !== tail) {
    const index = queue[head];
    head = (head + 1) % queue.length;
    queued[index] = 0;
    eachNeighbour(grid, index, (next, cost) => {
      const through = dist[index] + cost;
      if (through >= dist[next]) return;
      dist[next] = through;
      if (queued[next]) return;
      queued[next] = 1;
      queue[tail] = next;
      tail = (tail + 1) % queue.length;
    });
  }
  return field;
}

export function flowDirection(field: FlowField, from: Vec): Vec | null {
  const { grid, dist } = field;
  const index = cellOf(grid, from);
  let best = -1;
  if (!Number.isFinite(dist[index])) {
    // Every neighbour is blocked too (a room corner, say): head for the nearest open cell or it would press into the wall for good.
    best = nearestOpen(grid, index) ?? -1;
    if (best === index) return null;
  } else {
    let bestDist = dist[index];
    eachNeighbour(grid, index, (next) => {
      if (dist[next] >= bestDist) return;
      bestDist = dist[next];
      best = next;
    });
  }
  if (best < 0) return null;
  const dx = ((best % grid.cols) + 0.5) * CELL - from.x;
  const dy = (Math.floor(best / grid.cols) + 0.5) * CELL - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}
