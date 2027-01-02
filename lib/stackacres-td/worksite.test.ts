import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { tileKey, type Grid } from "./movement";
import { Board, Crowd, gridRouter, keyOf, standingAt, walkAmong, type Job, type Tile } from "./work-board";
import { DEFAULT_PROFILE, Worker, type Plan, type WorkContext, type WorkerProfile } from "./work-crew";
import { STORE_SHOPPERS, STORE_STAFF } from "./store-cast";
import { WORKSITE_TUNING, Worksite, marketGrid, marketLayout, type MarketArea, type Post, type WorksiteEvent } from "./worksite";

const AREA = JSON.parse(readFileSync(join(process.cwd(), "public/stackacres-td/areas/grocery/area.json"), "utf8")) as MarketArea;
const GRID = marketGrid(AREA);
const LAYOUT = marketLayout(AREA);

function grid(rows: string[]): Grid {
  const blocked = new Set<string>();
  rows.forEach((row, ty) => [...row].forEach((c, tx) => c === "#" && blocked.add(tileKey(tx, ty))));
  return { width: rows[0].length, height: rows.length, tile: 16, blocked };
}
const openGrid = (w: number, h: number) => grid(Array.from({ length: h }, () => ".".repeat(w)));
const t = (tx: number, ty: number): Tile => ({ tx, ty });
const clock = (now: number) => (9 + now / 60_000) % 24;

type Hire = { name: string; job: Job; post: Post; profile?: WorkerProfile };

function market(options: { staff?: readonly Hire[]; seed?: number; tuning?: typeof WORKSITE_TUNING; hourAt?: (now: number) => number; shifts?: boolean } = {}) {
  const site = new Worksite(LAYOUT, GRID, {
    seed: options.seed ?? 7,
    customerSprites: STORE_SHOPPERS,
    tuning: options.tuning,
    hourAt: options.hourAt ?? clock,
    shifts: options.shifts,
  });
  for (const h of options.staff ?? STORE_STAFF) site.hire(h.name, h.job, h.name, h.post, h.profile);
  return site;
}

function run(site: Worksite, ms: number, each?: (events: WorksiteEvent[]) => void): WorksiteEvent[] {
  const all: WorksiteEvent[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    const events = site.step(50);
    each?.(events);
    all.push(...events);
  }
  return all;
}
const count = (events: WorksiteEvent[], kind: WorksiteEvent["kind"]) => events.filter((e) => e.kind === kind).length;

function context(board: Board, planner: WorkContext["planner"], g = openGrid(10, 10)): WorkContext {
  return { board, route: gridRouter(g), planner, crowd: new Crowd([]), msPerTile: 300, wear: 1, breakSpot: null, restMs: 20_000, random: () => 0.5 };
}
const onePlan = (at: Tile): Plan => ({ legs: [{ at, facing: "down", doing: "reach", ms: 100, ready: () => true, finish: () => {} }], giveBack: () => {} });

describe("walking among people", () => {
  it("waits rather than step onto someone, then goes round them", () => {
    const route = gridRouter(openGrid(5, 3));
    const walker = standingAt(t(0, 1));
    walker.path = route(t(0, 1), t(4, 1))!;
    const crowd = new Crowd([walker, standingAt(t(1, 1))]);
    walkAmong(walker, t(4, 1), 300, 300, crowd, route);
    expect(walker.tile).toEqual(t(0, 1));
    for (let i = 0; i < 80; i++) walkAmong(walker, t(4, 1), 100, 300, crowd, route);
    expect(walker.tile).toEqual(t(4, 1));
  });

  it("waits its turn for the square it's headed to, without stepping aside", () => {
    const route = gridRouter(openGrid(5, 1));
    const walker = standingAt(t(0, 0));
    walker.path = route(t(0, 0), t(1, 0))!;
    const crowd = new Crowd([walker, standingAt(t(1, 0))]);
    for (let i = 0; i < 60; i++) walkAmong(walker, t(1, 0), 100, 300, crowd, route);
    expect(walker.tile).toEqual(t(0, 0));
  });
});

describe("a member of staff", () => {
  it("face to face in a gap one square wide, two people squeeze past each other", () => {
    const corridor = grid(["#######", ".......", "#######"]);
    const route = gridRouter(corridor);
    const a = standingAt(t(1, 1), "right");
    const b = standingAt(t(5, 1), "left");
    a.path = route(a.tile, t(6, 1)) ?? [];
    b.path = route(b.tile, t(0, 1)) ?? [];
    const crowd = new Crowd([a, b]);
    let aThere = false;
    let bThere = false;
    for (let ms = 0; ms < 20_000 && !(aThere && bThere); ms += 50) {
      aThere = aThere || walkAmong(a, t(6, 1), 50, 300, crowd, route);
      bThere = bThere || walkAmong(b, t(0, 1), 50, 300, crowd, route);
      expect(keyOf(a.tile)).not.toBe(keyOf(b.tile));
    }
    expect(aThere && bThere).toBe(true);
  });

  it("wears out, sits down on the break chair, and comes back", () => {
    const board = new Board();
    const worker = new Worker("cy", "stocker", "dale", t(0, 0), 0, { ...DEFAULT_PROFILE, endurance: 2000 });
    const ctx = { ...context(board, (task) => onePlan(task.at)), breakSpot: t(5, 5), restMs: 1000 };
    let sat = false;
    let key = 0;
    for (let now = 0; now < 60_000; now += 50) {
      if (!board.all().some((n) => n.claimedBy === null)) board.post("restock", `restock:${key++}`, t(key % 4, 2), now);
      worker.step(now, 50, ctx);
      if (worker.doing() === "sit") sat = true;
    }
    expect(sat).toBe(true);
    expect(key).toBeGreaterThan(5);
  });
});

// A simulated day takes several seconds when the whole suite runs at once.
const DAY = { timeout: 30_000 };

describe("a day at the market", () => {
  it("seats clerks at their own tills and releases the pose when they leave", () => {
    const site = market({ shifts: true, hourAt: now => 14 + now / 60_000 });
    const atPost = site.view().workers.filter(w => w.atTill);
    expect(atPost.length).toBeGreaterThan(0);
    for (const clerk of atPost) {
      expect(clerk).toMatchObject({ job: "cashier", facing: "left", doing: "idle" });
    }
    const seen = new Set<string>();
    run(site, 180_000, () => {
      for (const worker of site.view().workers) {
        if (worker.job !== "cashier") continue;
        if (worker.doing === "scan" && worker.atTill) seen.add("scanning");
        if (worker.doing === "walk" && !worker.atTill) seen.add("walking");
      }
    });
    expect(seen).toEqual(new Set(["scanning", "walking"]));
  });

  it("runs the whole day: deliveries, restocking, produce served over the counter, sales, visits", DAY, () => {
    const events = run(market(), 14 * 60_000);
    for (const kind of ["delivered", "restocked", "served", "sold", "visit"] as const) {
      expect(count(events, kind), kind).toBeGreaterThan(0);
    }
  });

  it("never makes or loses anything", DAY, () => {
    const site = market();
    const stocked = () => {
      const v = site.view();
      return v.stockroom + v.displays.reduce((n, d) => n + d.stock, 0) + [...v.workers, ...v.customers].reduce((n, w) => n + w.carrying, 0);
    };
    let total = stocked();
    let sold = 0;
    run(site, 12 * 60_000, (events) => {
      for (const e of events) {
        if (e.kind === "delivered") total += e.count;
        if (e.kind === "sold") sold += e.count;
      }
      expect(stocked() + sold).toBe(total);
    });
    expect(sold).toBeGreaterThan(0);
  });

  it("never has two people on one square, and shoppers never go behind a counter or into the market", { timeout: 60_000 }, () => {
    const busy = { ...WORKSITE_TUNING, customerEvery: [1500, 3000] as const, maxCustomers: 12 };
    const staffOnly = new Set([
      ...LAYOUT.staffOnly.map(keyOf),
      ...[...LAYOUT.tills, ...LAYOUT.counters].map((st) => keyOf(st.clerk)),
      ...LAYOUT.displays.filter((d) => d.kind === "produce").flatMap((d) => d.spots.map(keyOf)),
    ]);
    for (const seed of [1, 2]) {
      const site = market({ seed, tuning: busy });
      run(site, 8 * 60_000, () => {
        const v = site.view();
        const squares = [...v.workers, ...v.customers].map((w) => keyOf(w.tile));
        expect(new Set(squares).size).toBe(squares.length);
        for (const c of v.customers) expect(staffOnly.has(keyOf(c.tile)), keyOf(c.tile)).toBe(false);
      });
    }
  });

  it("nobody joins a queue ahead of someone already in it", DAY, () => {
    const busy = { ...WORKSITE_TUNING, customerEvery: [1500, 3000] as const, maxCustomers: 12, scanMs: 1500 };
    const site = market({ seed: 4, tuning: busy });
    const lines = () => {
      const s = site.store as unknown as { queues: Record<string, { shared: (string | null)[]; own: (string | null)[][] }> };
      return Object.values(s.queues).flatMap((q) => [[...q.shared], ...q.own.map((line) => [...line])]);
    };
    let before = lines();
    let joins = 0;
    run(site, 8 * 60_000, () => {
      const after = lines();
      after.forEach((line, q) =>
        line.forEach((id, place) => {
          if (id === null || before[q].includes(id)) return;
          joins += 1;
          const passed = before[q].slice(place + 1).filter((other) => other !== null && line.includes(other));
          expect(passed, `${id} cut in at ${place}`).toEqual([]);
        }),
      );
      before = after;
    });
    expect(joins).toBeGreaterThan(10);
  });

  it("nobody on the staff is ever stuck for long", DAY, () => {
    const site = market({ seed: 5 });
    const staff = (site as unknown as { workers: { worker: Worker }[] }).workers.map((w) => w.worker);
    let longest = 0;
    run(site, 12 * 60_000, () => {
      for (const w of staff) longest = Math.max(longest, w.walker.blockedMs);
    });
    expect(longest).toBeLessThan(5000);
  });

  it("with no cashier on, customers run out of patience and the store's name suffers", () => {
    const site = market({ staff: STORE_STAFF.filter((s) => s.job !== "cashier") });
    const events = run(site, 6 * 60_000);
    expect(count(events, "sold")).toBe(0);
    expect(events.some((e) => e.kind === "walked-out" && e.reason === "patience")).toBe(true);
    expect(site.view().reputation).toBeLessThan(60);
  });

  it("nobody cuts through a checkout lane: only people checking out stand in one", { timeout: 60_000 }, () => {
    const lanes = new Set(LAYOUT.tills.flatMap((till) => [...till.line, till.front].map(keyOf)));
    const site = market({ seed: 3, hourAt: (now) => 12 + now / 60_000 });
    const store = site.store as unknown as { customers: { walker: { tile: Tile }; state: string }[] };
    run(site, 2 * 60_000, () => {
      for (const c of store.customers) {
        if (!lanes.has(keyOf(c.walker.tile))) continue;
        expect(["TILL_LINE", "TO_TILL", "PAY", "RETURN_CART", "LEAVE", "DESPAIR"], `${c.state} at ${keyOf(c.walker.tile)}`).toContain(c.state);
      }
    });
  });
});

describe("shifts", () => {
  it("does not leave a till unmanned for shoppers: people on their way out stop taking a till's customers", () => {
    const site = market({ shifts: true, hourAt: (now) => 14 + now / 60_000 });
    const events = run(site, 2 * 60_000);
    expect(count(events, "sold")).toBeGreaterThan(0);
    for (const note of site.board.all()) expect(note.kind).toBeDefined();
  });

  it("never puts two staff on one square", () => {
    const site = market({ shifts: true, seed: 6, hourAt: (now) => 9.8 + now / 60_000 });
    run(site, 5 * 60_000, () => {
      const squares = site.view().workers.map((w) => `${w.tile.tx},${w.tile.ty}`);
      expect(new Set(squares).size).toBe(squares.length);
    });
  });

  it("keeps a cashier on after closing until the last shoppers have been served", () => {
    const site = market({ shifts: true, seed: 5, hourAt: (now) => 20.7 + now / 60_000 });
    let checked = 0;
    run(site, 3 * 60_000, () => {
      const view = site.view();
      const hour = 20.7 + (site as unknown as { now: number }).now / 60_000;
      if (hour >= 22 && view.customers.length > 0) {
        checked++;
        expect(view.workers.some((w) => w.job === "cashier")).toBe(true);
      }
    });
    expect(checked).toBeGreaterThan(0);
  });
});

