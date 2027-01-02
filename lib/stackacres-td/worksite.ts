/** A grocery market and the staff who run it, all working off one bulletin board. */

import { mulberry32 } from "@/lib/seeded-random";
import { tileKey, type Grid } from "./movement";
import type { Dir } from "./npc-routine";
import { Board, Crowd, faceToward, gridRouter, keyOf, sameTile, walkAmong, type Job, type Router, type Task, type Tile, type WalkerView } from "./work-board";
import { DEFAULT_PROFILE, Worker, type Plan, type WorkerProfile } from "./work-crew";
import { MARKET_HOURS, onDuty } from "./shifts";
import {
  GroceryMarket,
  type CustomerView,
  type DisplayLayout,
  type DisplayView,
  type MarketLayout,
  type QueueKind,
  type Spot,
  type Station,
  type StoreEvent,
  type StoreTuning,
} from "./work-store";

interface WorksiteTuning extends StoreTuning {
  msPerTile: number;
  restMs: number;
}

export function bareShelves(tuning: WorksiteTuning): WorksiteTuning {
  return { ...tuning, openStock: 0.25, delivery: 40, deliveries: [13] };
}

export function quietShop(tuning: WorksiteTuning): WorksiteTuning {
  return { ...tuning, maxCustomers: Math.min(tuning.maxCustomers, 8), customerEvery: [10_000, 20_000] };
}

export const WORKSITE_TUNING: WorksiteTuning = {
  msPerTile: 300,
  restMs: 20_000,
  perSpot: 3,
  restockAt: 0.5,
  crate: 8,
  fetchMs: 1400,
  stockMs: 1600,
  delivery: 320,
  deliveries: [7, 13],
  takeOrderMs: 600,
  pickMs: 900,
  handMs: 700,
  checkoutMs: 900,
  scanMs: 450,
  payMs: 900,
  browseMs: 1800,
  takeMs: 500,
  customerEvery: [4000, 8000],
  maxCustomers: 48,
  shelfWaitMs: 5000,
  patience: [30_000, 50_000],
  customerMsPerTile: 380,
  ...MARKET_HOURS,
  rushLift: 8,
};

export type WorksiteEvent = StoreEvent;

interface WorkerView extends WalkerView {
  job: Job;
  energy: number;
  onBreak: boolean;
}

interface WorksiteView {
  workers: WorkerView[];
  customers: CustomerView[];
  displays: DisplayView[];
  stockroom: number;
  reputation: number;
  open: boolean;
  notes: Task[];
}

export interface MarketArea {
  width: number;
  height: number;
  tile: number;
  blocked: [number, number][];
  props: { blocks: [number, number][] }[];
  zones: { tag: string; x: number; y: number; w: number; h: number }[];
}

export function marketGrid(area: MarketArea): Grid {
  const blocked = new Set<string>();
  for (const [tx, ty] of area.blocked) blocked.add(tileKey(tx, ty));
  for (const prop of area.props) for (const [tx, ty] of prop.blocks) blocked.add(tileKey(tx, ty));
  return { width: area.width, height: area.height, tile: area.tile, blocked };
}

const manhattan = (a: Tile, b: Tile) => Math.abs(a.tx - b.tx) + Math.abs(a.ty - b.ty);

export function marketLayout(area: MarketArea): MarketLayout {
  const grid = marketGrid(area);
  const byTag = new Map<string, Tile[]>();
  for (const z of area.zones) {
    const t = { tx: Math.floor(z.x / area.tile), ty: Math.floor(z.y / area.tile) };
    byTag.set(z.tag, [...(byTag.get(z.tag) ?? []), t]);
  }
  const one = (tag: string): Tile => {
    const t = byTag.get(tag)?.[0];
    if (!t) throw new Error(`The market has no ${tag} square`);
    return t;
  };
  const facingSolid = (t: Tile, fallback: Dir = "up"): Dir => {
    const solid = (dx: number, dy: number) => grid.blocked.has(tileKey(t.tx + dx, t.ty + dy));
    if (solid(0, -1)) return "up";
    if (solid(0, 1)) return "down";
    if (solid(-1, 0)) return "left";
    if (solid(1, 0)) return "right";
    return fallback;
  };
  const spot = (t: Tile, facing?: Dir): Spot => ({ ...t, facing: facing ?? facingSolid(t) });
  const behind = (tiles: Tile[], front: Tile): Spot[] => {
    const left = [...tiles];
    const out: Spot[] = [];
    let ahead = front;
    while (left.length > 0) {
      left.sort((a, b) => manhattan(a, ahead) - manhattan(b, ahead));
      const next = left.shift()!;
      out.push({ ...next, facing: faceToward(next, ahead, "up") });
      ahead = next;
    }
    return out;
  };

  const displays: DisplayLayout[] = [];
  for (const [tag, tiles] of byTag) {
    const [kind, name] = tag.split(":");
    if (kind === "shelf") displays.push({ id: name, kind: "shelf", spots: tiles.map((t) => spot(t)) });
    if (kind === "produce" && name.startsWith("table-")) displays.push({ id: name, kind: "produce", spots: tiles.map((t) => spot(t)) });
  }
  const station = (n: number, kind: "till" | "produce", front: "pay" | "order"): Station => {
    const c = one(`${kind}:${n}:clerk`);
    const f = one(`${kind}:${n}:${front}`);
    const at = { ...f, facing: faceToward(f, c, "up") };
    return { clerk: { ...c, facing: faceToward(c, f, "up") }, front: at, line: behind(byTag.get(`${kind}:${n}:line`) ?? [], at) };
  };
  const numbered = (kind: string) =>
    [...byTag.keys()]
      .map((tag) => new RegExp(`^${kind}:(\\d+):clerk$`).exec(tag))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => Number(m[1]))
      .sort((a, b) => a - b);
  const shared = (tag: string, stations: Station[]): Spot[] => {
    const tiles = byTag.get(tag) ?? [];
    if (tiles.length === 0) return [];
    const near = (t: Tile) => Math.min(...stations.map((st) => manhattan(st.front, t)));
    const head = [...tiles].sort((a, b) => near(a) - near(b))[0];
    const toward = [...stations].sort((a, b) => manhattan(a.front, head) - manhattan(b.front, head))[0].front;
    return [{ ...head, facing: faceToward(head, toward, "up") }, ...behind(tiles.filter((t) => !sameTile(t, head)), head)];
  };
  const tills = numbered("till").map((n) => station(n, "till", "pay"));
  const counters = numbered("produce").map((n) => station(n, "produce", "order"));
  const doorway = (tag: string) => [...(byTag.get("door") ?? []), ...(byTag.get(tag) ?? [])].map((t) => spot(t, "up"));
  const entrances = doorway("door:in");
  const exits = doorway("door:out");
  if (entrances.length === 0 || exits.length === 0) throw new Error("The market has no way in or no way out");
  const breakTile = byTag.get("break")?.[0];
  return {
    displays: displays.sort((a, b) => a.id.localeCompare(b.id)),
    stockroom: spot(one("stockroom"), "up"),
    counters,
    produceLine: shared("produce:line", counters),
    tills,
    tillLine: shared("till:line", tills),
    entrances,
    exits,
    carts: (byTag.get("cart") ?? []).map((t) => spot(t, "down")),
    staffOnly: byTag.get("staff") ?? [],
    breakSpot: breakTile ? spot(breakTile, "down") : null,
  };
}

const LEAVING_MS = 20_000;

type Shift = "on" | "leaving" | "off";

export type Post = { at: "till"; till: number } | { at: "produce"; counter: number } | { at: "stockroom" };

export class Worksite {
  readonly board = new Board();
  readonly store: GroceryMarket;
  private readonly workers: { worker: Worker; post: Post; shift: Shift; exit: Tile | null; leftAt: number }[] = [];
  private readonly shifts: boolean;
  private readonly hourAt: ((now: number) => number) | null;
  private shiftsStarted = false;
  private readonly route: Router;
  /** How staff get about: never down a checkout lane, where they'd meet the queue head on. */
  private readonly staffRoute: Router;
  private readonly tuning: WorksiteTuning;
  private readonly random: () => number;
  private events: WorksiteEvent[] = [];
  private now = 0;

  constructor(
    readonly layout: MarketLayout,
    route: Router | Grid,
    options: {
      seed: number;
      customerSprites: readonly string[];
      tuning?: WorksiteTuning;
      hourAt?: (now: number) => number;
      shifts?: boolean;
    },
  ) {
    if (layout.tills.length === 0 || layout.displays.length === 0) throw new Error("A market needs a till and something to sell");
    const tuning = (this.tuning = options.tuning ?? WORKSITE_TUNING);
    const site = (this.route = typeof route === "function" ? route : gridRouter(route));
    const lanes = new Set(layout.tills.filter((t) => t.line.length > 0).flatMap((t) => [...t.line, t.front].map(keyOf)));
    this.staffRoute =
      lanes.size === 0 ? site : (from, to, avoid) => (lanes.has(keyOf(to)) ? null : site(from, to, avoid ? new Set([...avoid, ...lanes]) : lanes));
    this.random = mulberry32(options.seed);
    this.hourAt = options.hourAt ?? null;
    this.shifts = options.shifts === true && this.hourAt !== null;
    this.store = new GroceryMarket(
      layout,
      tuning,
      (event) => {
        this.events.push(event);
      },
      this.random,
      options.customerSprites,
      options.hourAt ?? null,
    );
  }

  private postSpot(post: Post): Spot {
    if (post.at === "till") return this.layout.tills[post.till].clerk;
    if (post.at === "produce") return this.layout.counters[post.counter].clerk;
    const already = this.workers.filter((w) => w.post.at === "stockroom").length;
    return { ...this.layout.stockroom, tx: this.layout.stockroom.tx + already, ty: this.layout.stockroom.ty + 1, facing: "up" };
  }

  hire(name: string, job: Job, sprite: string, post: Post, profile: WorkerProfile = DEFAULT_PROFILE): void {
    if (this.workers.some(({ worker }) => worker.name === name)) throw new Error(`${name} is already on the staff`);
    const at = this.postSpot(post);
    const start = this.workers.some(({ worker }) => sameTile(worker.walker.tile, at)) ? { tx: at.tx, ty: at.ty + 1 } : at;
    const mine =
      post.at === "till"
        ? (task: Task) => task.kind !== "checkout" || task.key === `checkout:${post.till}`
        : post.at === "produce"
          ? (task: Task) => task.kind !== "serve" || task.key === `serve:${post.counter}`
          : undefined;
    this.workers.push({ worker: new Worker(name, job, sprite, start, this.now + (this.workers.length % 4) * 125, profile, at, mine), post, shift: "on", exit: null, leftAt: 0 });
  }

  private stockroomEntry(worker: Worker): Tile {
    const { tx, ty } = this.layout.stockroom;
    const squares = [0, 1, 2].flatMap((dx) => [1, 2].map((dy) => ({ tx: tx + dx, ty: ty + dy })));
    const busy = (square: Tile) =>
      this.workers.some((entry) => entry.shift !== "off" && entry.worker !== worker && sameTile(entry.worker.walker.tile, square)) ||
      this.store.walkers().some((walker) => sameTile(walker.tile, square));
    const reachable = squares.filter((square) => this.staffRoute(squares[0], square) !== null);
    return reachable.find((square) => !busy(square)) ?? reachable[0] ?? squares[0];
  }

  private changeShifts(): void {
    if (!this.hourAt) return;
    const wanted = onDuty(this.workers.map(({ worker }) => ({ name: worker.name, job: worker.job })), this.hourAt(this.now), this.tuning);
    if (this.store.walkers().length > 0 && !this.store.isOpen(this.now)) {
      for (const job of ["cashier", "produce"] as const) {
        const lead = this.workers.find(({ worker, shift }) => worker.job === job && shift === "on");
        if (lead) wanted.add(lead.worker.name);
      }
    }
    const first = !this.shiftsStarted;
    this.shiftsStarted = true;
    for (const entry of this.workers) {
      const here = wanted.has(entry.worker.name);
      if (first) {
        entry.shift = here ? "on" : "off";
      } else if (here && entry.shift === "off") {
        entry.worker.clockIn(this.stockroomEntry(entry.worker), this.now);
        entry.shift = "on";
        entry.exit = null;
      } else if (here && entry.shift === "leaving") {
        entry.shift = "on";
      } else if (!here && entry.shift === "on") {
        entry.worker.clockOut(this.board, this.now);
        entry.shift = "leaving";
        entry.leftAt = this.now;
        entry.exit = this.stockroomEntry(entry.worker);
        entry.worker.walker.path = this.staffRoute(entry.worker.walker.tile, entry.exit) ?? [];
      }
    }
  }

  private openStations(): Record<QueueKind, number[]> {
    const till = new Set<number>();
    const produce = new Set<number>();
    for (const { worker, post, shift } of this.workers) {
      if (worker.onBreak || shift !== "on") continue;
      if (post.at === "till" && worker.job === "cashier") till.add(post.till);
      if (post.at === "produce" && worker.job === "produce") produce.add(post.counter);
    }
    const sorted = (set: Set<number>) => [...set].sort((a, b) => a - b);
    return { till: sorted(till), produce: sorted(produce) };
  }

  settle(ms: number, stepMs = 50): void {
    for (let elapsed = 0; elapsed < ms; elapsed += stepMs) this.step(stepMs);
  }

  step(dt: number): WorksiteEvent[] {
    this.now += dt;
    if (this.shifts) this.changeShifts();
    const staff = this.workers.filter(({ shift }) => shift !== "off").map(({ worker }) => worker);
    this.store.tick(this.board, this.now, dt, this.route, new Crowd([...staff.map((w) => w.walker), ...this.store.walkers()]), this.openStations());
    const planner = (task: Task, worker: Worker): Plan | null => this.store.plan(task, worker, this.route);
    const everyone = new Crowd([...staff.map((w) => w.walker), ...this.store.walkers()]);
    for (const entry of this.workers) {
      const { worker, shift } = entry;
      if (shift === "off") continue;
      if (shift === "leaving") {
        const arrived = walkAmong(worker.walker, entry.exit ?? worker.walker.tile, dt, this.tuning.msPerTile * worker.profile.walk, everyone, this.staffRoute);
        if (arrived || this.now - entry.leftAt > LEAVING_MS) entry.shift = "off";
        continue;
      }
      const wear = staff.some((w) => w !== worker && w.has("brisk")) ? 1.2 : 1;
      worker.step(this.now, dt, {
        board: this.board,
        route: this.staffRoute,
        planner,
        crowd: everyone,
        msPerTile: this.tuning.msPerTile,
        wear,
        breakSpot: this.layout.breakSpot,
        restMs: this.tuning.restMs,
        random: this.random,
      });
    }
    const happened = this.events;
    this.events = [];
    return happened;
  }

  view(): WorksiteView {
    return {
      workers: this.workers
        .filter(({ shift }) => shift !== "off")
        .map(({ worker, post }) => {
          const view = worker.view();
          if (post.at === "till" && (view.doing === "idle" || view.doing === "scan") && view.stepLeft === 0) {
            const clerk = this.layout.tills[post.till].clerk;
            if (sameTile(view.tile, clerk)) {
              view.atTill = true;
              view.facing = clerk.facing;
            }
          }
          return { ...view, job: worker.job, energy: worker.energy, onBreak: worker.onBreak };
        }),
      customers: this.store.view(this.now),
      displays: this.store.displayView(),
      stockroom: this.store.stockroom,
      reputation: this.store.reputation,
      open: this.store.isOpen(this.now),
      notes: this.board.all(),
    };
  }
}
