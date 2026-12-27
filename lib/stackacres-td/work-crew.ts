/** A member of staff: IDLE -> CHOOSE_TASK -> MOVE -> WORK -> COMPLETE, with BREAK when worn out. */

import type { Dir } from "./npc-routine";
import {
  PRIORITY,
  faceToward,
  type Act,
  keyOf,
  makeWay,
  sameTile,
  standingAt,
  stepWalk,
  walkAmong,
  type Board,
  type Crowd,
  type Job,
  type Router,
  type Task,
  type Tile,
  type Walker,
  type WalkerView,
} from "./work-board";

export type WorkerState = "IDLE" | "CHOOSE_TASK" | "MOVE" | "WORK" | "COMPLETE" | "BREAK";

export const LOOK_EVERY_MS = 500;

export type Trait = "overworker" | "brisk" | "steady" | "dawdler";

export const TRAITS: Readonly<Record<Trait, { label: string; blurb: string }>> = {
  overworker: { label: "Overworker", blurb: "Never needs a break, but now and then fumbles a job and takes twice as long." },
  brisk: { label: "Brisk", blurb: "Works a tenth faster, and the pace wears the rest of the crew down sooner." },
  steady: { label: "Steady", blurb: "Tires a third slower than most." },
  dawdler: { label: "Dawdler", blurb: "Takes their time walking anywhere." },
};

export interface WorkerProfile {
  walk: number;
  hands: number;
  endurance: number;
  traits: readonly Trait[];
}

export const DEFAULT_PROFILE: WorkerProfile = { walk: 1, hands: 1, endurance: 120_000, traits: [] };

export const TIRED = 0.2;
const WEARY = 0.4;
const WALK_WEAR = 0.35;
const REST_HERE_AFTER_MS = 1500;
const WORK_BESIDE_AFTER_MS = 800;
const GIVE_UP_AFTER_MS = 15_000;
const FUMBLE_CHANCE = 0.06;

export interface Leg {
  at: Tile;
  facing: Dir;
  doing: Act;
  ms: number;
  ready: () => boolean;
  start?: (now: number) => void;
  finish: (now: number) => void;
  taskKey?: string;
  chains?: boolean;
  around?: boolean;
}

export interface Plan {
  legs: Leg[];
  giveBack: (count: number) => void;
  chain?: (worker: Worker) => { task: Task; legs: Leg[] } | null;
}

export type Planner = (task: Task, worker: Worker) => Plan | null;

export interface WorkContext {
  board: Board;
  route: Router;
  planner: Planner;
  crowd: Crowd;
  msPerTile: number;
  wear: number;
  breakSpot: Tile | null;
  restMs: number;
  random: () => number;
}

export class Worker {
  state: WorkerState = "IDLE";
  readonly walker: Walker;
  carrying = 0;
  energy = 1;
  private tasks: Task[] = [];
  private started = new Set<string>();
  private plan: Plan | null = null;
  private leg = 0;
  private workLeft = 0;
  private nextLook: number;
  private goal: Tile | null = null;
  readonly home: Tile | null;
  private readonly homeFacing: Dir;
  private seated = false;

  constructor(
    readonly name: string,
    readonly job: Job,
    readonly sprite: string,
    at: Tile,
    firstLook: number,
    readonly profile: WorkerProfile = DEFAULT_PROFILE,
    post: (Tile & { facing?: Dir }) | null = null,
    private readonly mine: (task: Task) => boolean = () => true,
  ) {
    this.walker = standingAt(at);
    this.nextLook = firstLook;
    this.home = post ? { tx: post.tx, ty: post.ty } : null;
    this.homeFacing = post?.facing ?? "down";
  }

  has(trait: Trait): boolean {
    return this.profile.traits.includes(trait);
  }

  get taskKey(): string | null {
    return this.tasks[0]?.key ?? null;
  }

  get onBreak(): boolean {
    return this.state === "BREAK";
  }

  private msPerTile(ctx: WorkContext): number {
    const weary = this.energy < WEARY ? 1.15 : 1;
    const dawdle = this.has("dawdler") ? 1.2 : 1;
    return ctx.msPerTile * this.profile.walk * weary * dawdle;
  }

  private wearOut(dt: number, rate: number, ctx: WorkContext): void {
    if (this.has("overworker")) return;
    const steady = this.has("steady") ? 0.7 : 1;
    this.energy = Math.max(0, this.energy - (dt / this.profile.endurance) * rate * steady * ctx.wear);
  }

  step(now: number, dt: number, ctx: WorkContext): void {
    const { board, route, planner } = ctx;
    for (let hops = 0; hops < 4; hops++) {
      switch (this.state) {
        case "IDLE":
          if (now < this.nextLook) {
            if (makeWay(this.walker, ctx.crowd, route) || this.walker.path.length > 0 || this.walker.stepLeft > 0) {
              const to = this.walker.path[this.walker.path.length - 1] ?? this.walker.tile;
              walkAmong(this.walker, to, dt, this.msPerTile(ctx), ctx.crowd, route);
            }
            return;
          }
          if (this.energy < TIRED) {
            this.goOnBreak(ctx);
            break;
          }
          this.state = "CHOOSE_TASK";
          break;

        case "CHOOSE_TASK": {
          const got = board.claim(this.name, this.job, this.walker.tile, route, 0, this.mine);
          if (!got) {
            this.rest(now);
            this.goHome(ctx);
            return;
          }
          const plan = planner(got.task, this);
          if (!plan || plan.legs.length === 0) {
            board.tear(got.task.key);
            this.rest(now);
            return;
          }
          this.tasks = [got.task];
          this.plan = plan;
          this.leg = 0;
          this.walker.path = got.path;
          this.goal = plan.legs[0].at;
          this.state = "MOVE";
          break;
        }

        case "MOVE": {
          if (this.glanceForWorse(now, ctx)) break;
          const arrived = walkAmong(this.walker, this.goal ?? this.walker.tile, dt, this.msPerTile(ctx), ctx.crowd, route);
          if (this.walker.stepLeft > 0) this.wearOut(dt, WALK_WEAR, ctx);
          if (!arrived) {
            this.whenHeldUp(now, ctx);
            return;
          }
          const leg = this.currentLeg();
          this.walker.facing = this.goal && !sameTile(this.goal, leg.at) ? faceToward(this.walker.tile, leg.at, leg.facing) : leg.facing;
          if (!leg.ready()) {
            if (leg.taskKey) {
              board.tear(leg.taskKey);
              this.tasks = this.tasks.filter((t) => t.key !== leg.taskKey);
              this.nextLeg(now, ctx);
              return;
            }
            this.abandon(board, now);
            return;
          }
          leg.start?.(now);
          const fumble = this.has("overworker") && ctx.random() < FUMBLE_CHANCE ? 2 : 1;
          const brisk = this.has("brisk") ? 0.9 : 1;
          this.workLeft = leg.ms * this.profile.hands * brisk * fumble;
          this.state = "WORK";
          return;
        }

        case "WORK": {
          this.workLeft -= dt;
          this.wearOut(dt, 1, ctx);
          if (this.workLeft > 0) return;
          const done = this.currentLeg();
          this.started.add(done.taskKey ?? this.tasks[0].key);
          done.finish(now);
          if (done.chains && this.plan?.chain) {
            const more = this.plan.chain(this);
            if (more) {
              this.tasks.push(more.task);
              this.plan.legs.splice(this.leg + 1, 0, ...more.legs.map((l) => ({ ...l, taskKey: more.task.key })));
            }
          }
          this.nextLeg(now, ctx);
          if ((this.state as WorkerState) === "COMPLETE") break;
          return;
        }

        case "COMPLETE":
          for (const task of this.tasks) board.tear(task.key);
          this.clear();
          this.rest(now);
          return;

        case "BREAK": {
          if (this.goal && !walkAmong(this.walker, this.goal, dt, this.msPerTile(ctx), ctx.crowd, route)) {
            if (this.walker.blockedMs < REST_HERE_AFTER_MS) return;
            this.walker.path = [];
          }
          this.goal = null;
          if (makeWay(this.walker, ctx.crowd, route) || this.walker.path.length > 0 || this.walker.stepLeft > 0) {
            this.seated = false;
            stepWalk(this.walker, dt, this.msPerTile(ctx), (t) => !ctx.crowd.isTaken(t, this.walker));
          } else if (ctx.breakSpot && sameTile(this.walker.tile, ctx.breakSpot)) {
            this.seated = true;
            this.walker.facing = "down";
          }
          this.energy = Math.min(1, this.energy + dt / ctx.restMs);
          if (this.energy < 1) return;
          this.seated = false;
          this.rest(now);
          return;
        }
      }
    }
  }

  private whenHeldUp(now: number, ctx: WorkContext): void {
    const leg = this.currentLeg();
    const next = this.walker.path[0];
    if (!leg || !this.goal || !next || !sameTile(next, this.goal)) return;
    if (leg.around && this.walker.blockedMs >= WORK_BESIDE_AFTER_MS) {
      const taken = ctx.crowd.taken(this.walker);
      let best: { at: Tile; path: Tile[] } | null = null;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
        const at = { tx: leg.at.tx + dx, ty: leg.at.ty + dy };
        if (taken.has(keyOf(at))) continue;
        const path = sameTile(at, this.walker.tile) ? [] : ctx.route(this.walker.tile, at, taken);
        if (path && (!best || path.length < best.path.length)) best = { at, path };
      }
      if (best) {
        this.goal = best.at;
        this.walker.path = best.path;
        this.walker.blockedMs = 0;
        this.walker.rerouted = false;
        return;
      }
    }
    if (this.walker.blockedMs >= GIVE_UP_AFTER_MS) this.putBack(ctx.board, now);
  }

  private putBack(board: Board, now: number): void {
    for (const task of this.tasks) {
      if (this.started.has(task.key)) board.tear(task.key);
      else board.release(task.key);
    }
    if (this.carrying > 0) this.plan?.giveBack(this.carrying);
    this.carrying = 0;
    this.walker.path = [];
    this.clear();
    this.rest(now);
  }

  private glanceForWorse(now: number, ctx: WorkContext): boolean {
    if (now < this.nextLook || this.leg !== 0 || this.carrying > 0 || this.tasks.length !== 1) return false;
    this.nextLook = now + LOOK_EVERY_MS;
    const current = this.tasks[0];
    const got = ctx.board.claim(this.name, this.job, this.walker.tile, ctx.route, PRIORITY[current.kind] + 1, this.mine);
    if (!got) return false;
    const plan = ctx.planner(got.task, this);
    if (!plan || plan.legs.length === 0) {
      ctx.board.release(got.task.key);
      return false;
    }
    ctx.board.release(current.key);
    this.tasks = [got.task];
    this.plan = plan;
    this.leg = 0;
    this.walker.path = got.path;
    this.goal = plan.legs[0].at;
    return true;
  }

  private nextLeg(now: number, ctx: WorkContext): void {
    this.leg += 1;
    if (this.leg >= this.legs().length) {
      this.state = "COMPLETE";
      return;
    }
    const path = ctx.route(this.walker.tile, this.currentLeg().at);
    if (!path) {
      this.abandon(ctx.board, now);
      return;
    }
    this.walker.path = path;
    this.goal = this.currentLeg().at;
    this.state = "MOVE";
  }

  private goHome(ctx: WorkContext): void {
    if (!this.home || this.walker.path.length > 0 || this.walker.stepLeft > 0) return;
    if (sameTile(this.walker.tile, this.home)) {
      this.walker.facing = this.homeFacing;
      return;
    }
    const path = ctx.route(this.walker.tile, this.home, ctx.crowd.taken(this.walker));
    if (path) this.walker.path = path;
  }

  private goOnBreak(ctx: WorkContext): void {
    this.state = "BREAK";
    this.goal = null;
    if (!ctx.breakSpot) return;
    const path = ctx.route(this.walker.tile, ctx.breakSpot);
    if (path && path.length > 0) {
      this.walker.path = path;
      this.goal = ctx.breakSpot;
    }
  }

  private abandon(board: Board, now: number): void {
    const [first, ...rest] = this.tasks;
    if (first) board.tear(first.key);
    for (const task of rest) {
      if (this.started.has(task.key)) board.tear(task.key);
      else board.release(task.key);
    }
    if (this.carrying > 0) this.plan?.giveBack(this.carrying);
    this.carrying = 0;
    this.walker.path = [];
    this.clear();
    this.rest(now);
  }

  clockOut(board: Board, now: number): void {
    this.abandon(board, now);
  }

  clockIn(at: Tile, now: number): void {
    this.clear();
    this.carrying = 0;
    this.energy = 1;
    Object.assign(this.walker, standingAt(at));
    this.rest(now);
  }

  private clear(): void {
    this.tasks = [];
    this.started.clear();
    this.plan = null;
    this.leg = 0;
    this.workLeft = 0;
    this.goal = null;
  }

  private rest(now: number): void {
    this.state = "IDLE";
    this.nextLook = now + LOOK_EVERY_MS;
  }

  private legs(): Leg[] {
    return this.plan?.legs ?? [];
  }

  private currentLeg(): Leg {
    return this.legs()[this.leg];
  }

  doing(): Act {
    if (this.state === "WORK") return this.currentLeg().doing;
    const walking = this.walker.stepLeft > 0 || this.walker.path.length > 0;
    if (walking) return this.carrying > 0 ? "carry" : "walk";
    if (this.state === "BREAK" && this.seated) return "sit";
    return "idle";
  }

  view(): WalkerView {
    const { tile, from, stepMs, stepLeft, facing } = this.walker;
    return { id: this.name, sprite: this.sprite, tile, from, stepMs, stepLeft, facing, doing: this.doing(), carrying: this.carrying };
  }
}
