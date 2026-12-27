/** The bulletin board a shop's staff work from, and how everyone in the shop walks the grid. */

import { tilePath, type Grid } from "./movement";
import type { Dir } from "./npc-routine";

export interface Tile {
  tx: number;
  ty: number;
}

export type TaskKind = "restock" | "serve" | "checkout";

export type Job = "stocker" | "produce" | "cashier";

export const JOB_TASKS: Record<Job, readonly TaskKind[]> = {
  stocker: ["restock"],
  produce: ["serve"],
  cashier: ["checkout"],
};

export const PRIORITY: Record<TaskKind, number> = { checkout: 3, serve: 3, restock: 2 };

export type Act = "walk" | "carry" | "idle" | "reach" | "give" | "scan" | "sit" | "despair";

export interface Task {
  id: number;
  kind: TaskKind;
  key: string;
  at: Tile;
  postedAt: number;
  claimedBy: string | null;
}

export function keyOf(t: Tile): string {
  return `${t.tx},${t.ty}`;
}

export type Router = (from: Tile, to: Tile, avoid?: ReadonlySet<string>) => Tile[] | null;

class Avoiding extends Set<string> {
  constructor(
    private readonly walls: ReadonlySet<string>,
    private readonly avoid: ReadonlySet<string>,
    private readonly goal: string,
  ) {
    super();
  }

  override has(key: string): boolean {
    return this.walls.has(key) || (key !== this.goal && this.avoid.has(key));
  }
}

export function gridRouter(grid: Grid): Router {
  return (from, to, avoid) => {
    const g = avoid && avoid.size > 0 ? { ...grid, blocked: new Avoiding(grid.blocked, avoid, keyOf(to)) } : grid;
    return tilePath(g, [from.tx, from.ty], [to.tx, to.ty])?.map(([tx, ty]) => ({ tx, ty })) ?? null;
  };
}

export function sameTile(a: Tile, b: Tile): boolean {
  return a.tx === b.tx && a.ty === b.ty;
}

export function tileDistance(a: Tile, b: Tile): number {
  return Math.max(Math.abs(a.tx - b.tx), Math.abs(a.ty - b.ty));
}

export class Board {
  private readonly notes = new Map<string, Task>();
  private nextId = 1;

  post(kind: TaskKind, key: string, at: Tile, now: number): Task {
    const up = this.notes.get(key);
    if (up) return up;
    const task: Task = { id: this.nextId++, kind, key, at, postedAt: now, claimedBy: null };
    this.notes.set(key, task);
    return task;
  }

  has(key: string): boolean {
    return this.notes.has(key);
  }

  get(key: string): Task | undefined {
    return this.notes.get(key);
  }

  tear(key: string): void {
    this.notes.delete(key);
  }

  release(key: string): void {
    const task = this.notes.get(key);
    if (task) task.claimedBy = null;
  }

  claimKey(key: string, worker: string): Task | null {
    const task = this.notes.get(key);
    if (!task || task.claimedBy !== null) return null;
    task.claimedBy = worker;
    return task;
  }

  all(): Task[] {
    return [...this.notes.values()];
  }

  claim(
    worker: string,
    job: Job,
    from: Tile,
    route: Router,
    atLeast = 0,
    mine: (task: Task) => boolean = () => true,
  ): { task: Task; path: Tile[] } | null {
    const kinds = JOB_TASKS[job];
    const open = this.all()
      .filter((task) => task.claimedBy === null && kinds.includes(task.kind) && PRIORITY[task.kind] >= atLeast && mine(task))
      .sort(
        (a, b) =>
          PRIORITY[b.kind] - PRIORITY[a.kind] || tileDistance(from, a.at) - tileDistance(from, b.at) || a.postedAt - b.postedAt || a.id - b.id,
      );
    for (const task of open) {
      const path = sameTile(from, task.at) ? [] : route(from, task.at);
      if (!path) continue;
      task.claimedBy = worker;
      return { task, path };
    }
    return null;
  }
}

export interface Walker {
  tile: Tile;
  from: Tile;
  path: Tile[];
  stepMs: number;
  stepLeft: number;
  facing: Dir;
  blockedMs: number;
  rerouted: boolean;
}

export function standingAt(tile: Tile, facing: Dir = "down"): Walker {
  return { tile, from: tile, path: [], stepMs: 0, stepLeft: 0, facing, blockedMs: 0, rerouted: false };
}

export function faceToward(from: Tile, to: Tile, current: Dir): Dir {
  const dx = to.tx - from.tx;
  const dy = to.ty - from.ty;
  if (dx === 0 && dy === 0) return current;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  if (Math.abs(dy) > Math.abs(dx)) return dy > 0 ? "down" : "up";
  const horizontal: Dir = dx > 0 ? "right" : "left";
  const vertical: Dir = dy > 0 ? "down" : "up";
  return current === vertical ? vertical : horizontal;
}

export function stepWalk(walker: Walker, dt: number, msPerTile: number, canEnter?: (t: Tile) => boolean): boolean {
  let left = dt;
  for (;;) {
    if (walker.stepLeft > 0) {
      const used = Math.min(left, walker.stepLeft);
      walker.stepLeft -= used;
      left -= used;
      if (walker.stepLeft > 0) return false;
    }
    const next = walker.path[0];
    if (!next) {
      walker.from = walker.tile;
      walker.blockedMs = 0;
      walker.rerouted = false;
      return true;
    }
    if (canEnter && !canEnter(next)) {
      walker.from = walker.tile;
      walker.blockedMs += left;
      return false;
    }
    walker.path.shift();
    walker.blockedMs = 0;
    walker.rerouted = false;
    const diagonal = next.tx !== walker.tile.tx && next.ty !== walker.tile.ty;
    walker.facing = faceToward(walker.tile, next, walker.facing);
    walker.from = walker.tile;
    walker.tile = next;
    walker.stepMs = diagonal ? msPerTile * Math.SQRT2 : msPerTile;
    walker.stepLeft = walker.stepMs;
    if (left <= 0) return false;
  }
}

export const REROUTE_AFTER_MS = 600;
export const SIDESTEP_AFTER_MS = 2400;

export class Crowd {
  private readonly walkers: readonly Walker[];

  constructor(walkers: readonly Walker[]) {
    this.walkers = walkers;
  }

  taken(self: Walker): Set<string> {
    const out = new Set<string>();
    for (const w of this.walkers) {
      if (w === self) continue;
      out.add(keyOf(w.tile));
      if (w.stepLeft > 0) out.add(keyOf(w.from));
    }
    return out;
  }

  waitingOn(t: Tile, self: Walker): Walker[] {
    return this.walkers.filter((w) => w !== self && w.stepLeft === 0 && w.blockedMs > 0 && w.path[0] !== undefined && sameTile(w.path[0], t));
  }

  headOn(self: Walker): Walker | undefined {
    const next = self.path[0];
    if (!next) return undefined;
    return this.walkers.find((w) => w !== self && w.stepLeft === 0 && sameTile(w.tile, next) && w.path[0] !== undefined && sameTile(w.path[0], self.tile));
  }

  isTaken(t: Tile, self: Walker): boolean {
    const k = keyOf(t);
    return this.walkers.some((w) => w !== self && (keyOf(w.tile) === k || (w.stepLeft > 0 && keyOf(w.from) === k)));
  }
}

export const SQUEEZE_AFTER_MS = 500;

function stepOnto(walker: Walker, msPerTile: number): void {
  const next = walker.path.shift();
  if (!next) return;
  const diagonal = next.tx !== walker.tile.tx && next.ty !== walker.tile.ty;
  walker.facing = faceToward(walker.tile, next, walker.facing);
  walker.from = walker.tile;
  walker.tile = next;
  walker.stepMs = diagonal ? msPerTile * Math.SQRT2 : msPerTile;
  walker.stepLeft = walker.stepMs;
  walker.blockedMs = 0;
  walker.rerouted = false;
}

export function walkAmong(walker: Walker, goal: Tile, dt: number, msPerTile: number, crowd: Crowd, route: Router): boolean {
  if (stepWalk(walker, dt, msPerTile, (t) => !crowd.isTaken(t, walker))) return true;
  if (walker.stepLeft > 0 || walker.blockedMs === 0) return false;
  const inTheWay = walker.path[0];
  // Face to face in a gap one square wide, neither can go round: they squeeze past, trading squares in one step so
  // they never stand on the same one.
  const facing = walker.blockedMs >= SQUEEZE_AFTER_MS ? crowd.headOn(walker) : undefined;
  if (facing) {
    stepOnto(walker, msPerTile);
    stepOnto(facing, msPerTile);
    return false;
  }
  const waitingForGoal = inTheWay !== undefined && sameTile(inTheWay, goal);
  if (!walker.rerouted && walker.blockedMs >= REROUTE_AFTER_MS) {
    walker.rerouted = true;
    const round = route(walker.tile, goal, crowd.taken(walker));
    if (round && round.length > 0 && !(inTheWay && sameTile(round[0], inTheWay))) walker.path = round;
    return false;
  }
  if (!waitingForGoal && walker.blockedMs >= SIDESTEP_AFTER_MS) {
    const taken = crowd.taken(walker);
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const side = { tx: walker.tile.tx + dx, ty: walker.tile.ty + dy };
      if (taken.has(keyOf(side))) continue;
      const step = route(walker.tile, side);
      if (!step || step.length !== 1) continue;
      const onward = route(side, goal);
      if (!onward) continue;
      walker.path = [side, ...onward];
      walker.blockedMs = 0;
      walker.rerouted = false;
      break;
    }
  }
  return false;
}

export function makeWay(walker: Walker, crowd: Crowd, route: Router): boolean {
  if (walker.stepLeft > 0 || walker.path.length > 0) return false;
  const waiting = crowd.waitingOn(walker.tile, walker);
  if (waiting.length === 0) return false;
  const theirWay = new Set(waiting.flatMap((w) => w.path.map(keyOf)));
  const taken = crowd.taken(walker);
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    const side = { tx: walker.tile.tx + dx, ty: walker.tile.ty + dy };
    const k = keyOf(side);
    if (taken.has(k) || theirWay.has(k)) continue;
    const step = route(walker.tile, side);
    if (!step || step.length !== 1) continue;
    walker.path = [side];
    return true;
  }
  return false;
}

export interface WalkerView {
  id: string;
  sprite: string;
  tile: Tile;
  from: Tile;
  stepMs: number;
  stepLeft: number;
  facing: Dir;
  doing: Act;
  carrying: number;
  raise?: number;
}
