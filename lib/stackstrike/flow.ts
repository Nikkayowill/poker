import { cellOf, nearestOpen, type NavGrid } from "./pathfinding";
import type { Vec } from "./types";

/** Walking distance to the nearest player, built once and read by every zombie, so a crowd costs the same to steer as one. */

export interface FlowField {
  grid: NavGrid;
  dist: Float32Array;
  goal: number;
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

export function buildFlow(grid: NavGrid, goals: Vec | readonly Vec[], into?: FlowField): FlowField {
  const size = grid.cols * grid.rows;
  const dist = into && into.dist.length === size ? into.dist : new Float32Array(size);
  dist.fill(Infinity);
  const starts: number[] = [];
  for (const goal of Array.isArray(goals) ? (goals as readonly Vec[]) : [goals as Vec]) {
    const start = nearestOpen(grid, cellOf(grid, goal));
    if (start !== null && !starts.includes(start)) starts.push(start);
  }
  const field: FlowField = { grid, dist, goal: starts[0] ?? -1 };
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
    const col = index % grid.cols;
    const row = (index - col) / grid.cols;
    for (const [dc, dr, cost] of STEPS) {
      const nc = col + dc;
      const nr = row + dr;
      if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
      const next = nr * grid.cols + nc;
      if (grid.blocked[next]) continue;
      // A diagonal may not cut the corner of a wall.
      if (dc !== 0 && dr !== 0 && (grid.blocked[row * grid.cols + nc] || grid.blocked[nr * grid.cols + col])) continue;
      const through = dist[index] + cost;
      if (through < dist[next]) {
        dist[next] = through;
        if (!queued[next]) {
          queued[next] = 1;
          queue[tail] = next;
          tail = (tail + 1) % queue.length;
        }
      }
    }
  }
  return field;
}

export function flowDirection(field: FlowField, from: Vec): Vec | null {
  const { grid, dist } = field;
  const index = cellOf(grid, from);
  if (!Number.isFinite(dist[index])) {
    // Every neighbour is blocked too (a room corner, say): head for the nearest open cell or it would press into the wall for good.
    const open = nearestOpen(grid, index);
    if (open === null || open === index) return null;
    const dx = ((open % grid.cols) + 0.5) * grid.cell - from.x;
    const dy = (Math.floor(open / grid.cols) + 0.5) * grid.cell - from.y;
    const length = Math.hypot(dx, dy) || 1;
    return { x: dx / length, y: dy / length };
  }
  const col = index % grid.cols;
  const row = (index - col) / grid.cols;
  let best = -1;
  let bestDist = dist[index];
  for (const [dc, dr] of STEPS) {
    const nc = col + dc;
    const nr = row + dr;
    if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
    const next = nr * grid.cols + nc;
    if (grid.blocked[next]) continue;
    if (dc !== 0 && dr !== 0 && (grid.blocked[row * grid.cols + nc] || grid.blocked[nr * grid.cols + col])) continue;
    if (dist[next] < bestDist) {
      bestDist = dist[next];
      best = next;
    }
  }
  if (best < 0) return null;
  const cx = ((best % grid.cols) + 0.5) * grid.cell;
  const cy = (Math.floor(best / grid.cols) + 0.5) * grid.cell;
  const dx = cx - from.x;
  const dy = cy - from.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}
