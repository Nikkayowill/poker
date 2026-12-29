/** The people in the restaurant, walked round the room to match the shift being worked. */

import { cellKey, seatApproach, type RestaurantPlan, type Seat, type Station } from "@/lib/stackacres/restaurant-layout";
import { YOU, carriedPlate, stationsFor, type RestaurantHire, type Shift, type Ticket } from "@/lib/stackacres/restaurant-shift";
import { platePicture } from "@/lib/stackacres/restaurant-menu";
import type { CookStep } from "@/lib/stackacres/restaurant-cooking";
import type { Dir } from "./npc-routine";
import { Crowd, makeWay, sameTile, standingAt, walkAmong, type Act, type Router, type Tile, type Walker, type WalkerView } from "./work-board";

const MS_PER_TILE = 130;
const SEATED_RAISE = 10;
const MOST_STOPS = 5;

interface Stop {
  at: Tile;
  face: Dir;
  act: Act;
  ms: number;
  hop?: boolean;
  home?: boolean;
  carrying?: boolean;
}

interface Actor {
  id: string;
  sprite: string;
  walker: Walker;
  stops: Stop[];
  routed: boolean;
  stayed: number;
  key: string;
  seat: Seat | null;
  fed: boolean;
  leaving: boolean;
}

interface FloorPiece {
  key: string;
  piece: string;
  at: Tile;
  lift?: number;
}

const PASS_TOP = 13;
const TABLE_TOP = 7;

export class RestaurantFloor {
  private readonly staff: Actor[];
  private readonly guests = new Map<string, Actor>();
  private readonly stationOf = new Map<string, Station>();
  private readonly queue: Tile[];
  private readonly home = new Map<string, Stop>();
  private pieces: FloorPiece[] = [];
  deliverySeat: Seat | undefined;
  private started = false;
  /** The restaurant seats its guests; the bakery serves over the counter, and each has its own way of walking. */
  private readonly dining: boolean;
  private readonly reachable = new Map<string, boolean>();

  constructor(
    private readonly plan: RestaurantPlan,
    hires: readonly RestaurantHire[],
    private readonly open: (tile: Tile) => boolean,
    private readonly route: Router,
  ) {
    this.dining = !plan.seats.some(seat => seat.pickup);
    const taken = new Set<string>(this.dining ? [cellKey(plan.door)] : []);
    this.staff = hires.map((hire) => {
      const home = this.homeOf(hire, taken);
      taken.add(cellKey(home.at));
      this.home.set(hire.name, home);
      return this.actor(hire.name, hire.name, home);
    });
    const pickup = plan.seats.filter((seat) => seat.pickup);
    const host = plan.host;
    if (host && pickup.length) {
      const at = { tx: host.at.tx, ty: host.at.ty + 1 };
      const reserved = new Set([...taken, cellKey(plan.door), cellKey(at), ...pickup.map((seat) => cellKey(seat.at))]);
      this.queue = this.near(at, 24, reserved).filter((tile) => tile.ty >= at.ty)
        .sort((a, b) => Math.abs(a.tx - at.tx) - Math.abs(b.tx - at.tx)).slice(0, 8);
    } else {
      const reserved = new Set([...taken, ...plan.seats.map(seat => cellKey(seat.serveFrom))]);
      this.queue = host ? this.near({ tx: host.at.tx + 1, ty: host.at.ty }, 12, reserved) : [];
    }
  }

  // An open square behind furniture can be cut off from the door.
  private accessible(tile: Tile): boolean {
    if (!this.open(tile)) return false;
    if (!this.dining) return true;
    const key = cellKey(tile);
    if (!this.reachable.has(key)) this.reachable.set(key, this.route(this.plan.door, tile) !== null);
    return this.reachable.get(key)!;
  }

  private near(at: Tile, count: number, taken: ReadonlySet<string>): Tile[] {
    const found: { tile: Tile; d: number }[] = [];
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const tile = { tx: at.tx + dx, ty: at.ty + dy };
        if (this.open(tile) && !taken.has(cellKey(tile))) found.push({ tile, d: Math.hypot(dx, dy) });
      }
    }
    const spots: Tile[] = [];
    for (const { tile } of found.sort((a, b) => a.d - b.d)) {
      if (this.accessible(tile)) spots.push(tile);
      if (spots.length === count) break;
    }
    return spots;
  }

  private homeOf({ role }: RestaurantHire, taken: ReadonlySet<string>): Stop {
    const { host, stoves, prep, pass } = this.plan;
    const server = this.plan.seats.some((s) => s.pickup) ? pass[0]?.use : pass[0]?.pickUp;
    const want = role === "host" ? host?.use : role === "cook" ? (stoves[0] ?? prep[0])?.use : server;
    const at = this.near(want ?? this.plan.door, 1, taken)[0] ?? this.plan.door;
    return { at, face: "down", act: "idle", ms: 0, home: true };
  }

  private actor(id: string, sprite: string, stop: Stop): Actor {
    return { id, sprite, walker: standingAt(stop.at, stop.face), stops: [stop], routed: true, stayed: 0, key: "", seat: null, fed: false, leaving: false };
  }

  private send(actor: Actor, stops: Stop[]): void {
    actor.stops = stops;
    actor.walker.path = [];
    actor.walker.blockedMs = 0;
    actor.walker.rerouted = false;
    actor.routed = false;
    actor.stayed = 0;
  }

  private station(ticket: Ticket, step: CookStep, held: Set<string>): Station | null {
    const key = `${ticket.id}:${step}`;
    const had = this.stationOf.get(key);
    if (had) return had;
    const available = stationsFor(this.plan, step).filter(s => !held.has(s.id));
    const cook = this.dining && this.staff.find(a => a.id === ticket.by);
    // Compare walkable routes, not straight lines through the counters.
    const station = cook && available.length > 1
      ? available.map(s => ({ s, distance: this.route(cook.walker.tile, s.use)?.length ?? Infinity }))
        .sort((a, b) => a.distance - b.distance)[0].s
      : available[0] ?? null;
    if (station) {
      this.stationOf.set(key, station);
      held.add(station.id);
    }
    return station;
  }

  sync(shift: Shift): void {
    const seats = new Map(this.plan.seats.map((seat) => [seat.id, seat]));
    this.deliverySeat = seats.get(carriedPlate(shift.tickets)?.seat ?? "");
    const live = new Set(shift.tickets.filter(ticket => !this.dining || ticket.by !== null).map((ticket) => `${ticket.id}:${ticket.step}`));
    for (const key of this.stationOf.keys()) if (!live.has(key)) this.stationOf.delete(key);
    const held = new Set([...this.stationOf.values()].map((s) => s.id));
    const jobs = new Map<string, { key: string; stops: Stop[] }>();
    const pieces: FloorPiece[] = [];
    let up = 0;

    for (const ticket of shift.tickets) {
      const seat = seats.get(ticket.seat);
      if (ticket.step === "prep" || ticket.step === "cook" || ticket.step === "plate") {
        if (ticket.by === null) continue;
        const station = this.station(ticket, ticket.step, held);
        if (!station) continue;
        if (ticket.step === "cook") pieces.push({ key: `lit:${station.id}`, piece: "stove-on", at: station.at });
        const face: Dir = station.use.ty > station.at.ty ? "up" : "down";
        if (ticket.by !== YOU) jobs.set(ticket.by, { key: `${ticket.id}:${ticket.step}`, stops: [{ at: station.use, face, act: "reach", ms: 0 }] });
        continue;
      }
      if (!seat) continue;
      const pass = this.plan.pass[Math.floor(up / 2) % Math.max(1, this.plan.pass.length)];
      if (ticket.step === "serve" && ticket.by !== YOU && pass) {
        pieces.push({ key: `up:${ticket.id}`, piece: platePicture(ticket.dish), at: { tx: pass.at.tx + (up % 2), ty: pass.at.ty }, lift: PASS_TOP });
        up += 1;
      }
      if (ticket.step === "eat" && !seat.pickup) pieces.push({ key: `on:${ticket.id}`, piece: platePicture(ticket.dish), at: seat.plate, lift: TABLE_TOP });
      if (ticket.step === "clear" && !seat.pickup) pieces.push({ key: `on:${ticket.id}`, piece: "plate-empty", at: seat.plate, lift: TABLE_TOP });
      if (ticket.by !== null && (ticket.step === "serve" || ticket.step === "clear")) {
        const table: Stop = { at: seat.serveFrom, face: seat.pickup ? "down" : "up", act: "give", ms: 500, carrying: this.dining && ticket.step === "serve" };
        const pickUp: Stop[] = ticket.step === "serve" && pass?.pickUp
          ? [{ at: seat.pickup ? pass.use : pass.pickUp, face: seat.pickup ? "down" : "up", act: "reach", ms: 200 }] : [];
        jobs.set(ticket.by, { key: `${ticket.id}:${ticket.step}`, stops: [...pickUp, table] });
      }
    }
    for (const guest of shift.waiting) {
      const seat = guest.seat === null ? undefined : seats.get(guest.seat);
      if (guest.by !== null && seat) jobs.set(guest.by, { key: `${guest.id}:seat`, stops: [{ at: seat.serveFrom, face: seat.pickup ? "down" : "up", act: "give", ms: 400 }] });
    }
    if (shift.display?.length) {
      const counter = this.plan.seats.filter(seat => seat.pickup);
      shift.display.slice(0, counter.length).forEach(({ dish }, i) => {
        pieces.push({ key: `display:${i}:${dish}`, piece: platePicture(dish), at: counter[i].plate, lift: PASS_TOP });
      });
    }
    this.pieces = pieces;

    for (const actor of this.staff) {
      const job = jobs.get(actor.id);
      const key = job?.key ?? "";
      if (key === actor.key) continue;
      actor.key = key;
      const home = this.home.get(actor.id)!;
      const errand = actor.stops.filter((stop) => !stop.home && stop.act === "give");
      if (!job && errand.length > 0) actor.stops = [...actor.stops, home];
      else if (job && errand.length > 0) actor.stops = [...actor.stops.filter((stop) => !stop.home), ...job.stops].slice(-MOST_STOPS);
      else this.send(actor, job?.stops ?? [home]);
      if (errand.length > 0) actor.routed = false;
    }

    this.syncGuests(shift, seats);
    this.started = true;
  }

  private syncGuests(shift: Shift, seats: ReadonlyMap<string, Seat>): void {
    const here = new Set<string>();
    let place = 0;
    for (const guest of shift.waiting) {
      here.add(guest.id);
      const seat = guest.seat === null ? undefined : seats.get(guest.seat);
      // Extra walk-ins wait outside instead of stacking on the host.
      if (this.dining && !seat && place >= this.queue.length) continue;
      const actor = this.guest(guest.id, guest.guest);
      if (!actor) continue;
      if (seat) this.seat(actor, seat);
      else {
        const at = this.queue[place % Math.max(1, this.queue.length)] ?? this.plan.door;
        const key = `wait:${cellKey(at)}`;
        if (actor.key !== key) {
          actor.key = key;
          this.send(actor, [{ at, face: this.plan.seats.some((s) => s.pickup) ? "up" : "left", act: "idle", ms: 0 }]);
        }
        place += 1;
      }
    }
    for (const ticket of shift.tickets) {
      const seat = seats.get(ticket.seat);
      if (!seat || ticket.step === "clear") continue;
      if (seat.pickup && ticket.step === "eat") {
        const leaving = this.guests.get(ticket.id);
        if (leaving) leaving.fed = true;
        continue;
      }
      here.add(ticket.id);
      const actor = this.guest(ticket.id, ticket.guest, !this.started);
      if (!actor) continue;
      if (ticket.step === "eat") actor.fed = true;
      this.seat(actor, seat);
    }
    for (const [id, actor] of this.guests) {
      if (here.has(id) || actor.leaving) continue;
      actor.leaving = true;
      const stops: Stop[] = [];
      const approach = actor.seat && !actor.seat.pickup && sameTile(actor.walker.tile, actor.seat.at) ? this.approach(actor.seat) : null;
      if (approach) stops.push({ at: approach, face: "down", act: "idle", ms: 0, hop: true });
      if (!actor.fed) stops.push({ at: approach ?? actor.walker.tile, face: "down", act: "despair", ms: 900 });
      stops.push({ at: this.plan.door, face: "down", act: "idle", ms: 0 });
      this.send(actor, stops);
    }
  }

  private approach(seat: Seat): Tile | null {
    return seatApproach(seat, { has: (key) => this.accessible(tileOf(key)) });
  }

  private guest(id: string, sprite: string, seated = false): Actor | null {
    let actor = this.guests.get(id);
    if (!actor) {
      // Arrivals in the same snapshot enter single file, including after resuming.
      if (this.dining && !seated && [...this.guests.values(), ...this.staff].some(({ walker }) =>
        sameTile(walker.tile, this.plan.door) || (walker.stepLeft > 0 && sameTile(walker.from, this.plan.door)))) return null;
      actor = this.actor(id, sprite, { at: this.plan.door, face: "up", act: "idle", ms: 0 });
      this.guests.set(id, actor);
    }
    return actor;
  }

  private seat(actor: Actor, seat: Seat): void {
    if (actor.key === `seat:${seat.id}`) return;
    actor.key = `seat:${seat.id}`;
    actor.seat = seat;
    const sit: Stop = { at: seat.at, face: seat.facing, act: seat.pickup ? "idle" : "sit", ms: 0, hop: !seat.pickup };
    if (!this.started && this.dining) {
      actor.walker = standingAt(seat.at, seat.facing);
      actor.stops = [sit];
      actor.routed = true;
      return;
    }
    const approach = seat.pickup ? null : this.approach(seat);
    if (this.dining) {
      if (!approach) sit.hop = false;
      this.send(actor, approach ? [{ at: approach, face: seat.facing, act: "idle", ms: 0 }, sit] : [sit]);
      return;
    }
    if (!seat.pickup && !approach) return;
    const { host } = this.plan;
    // Customers order on the public side, then walk to pickup or approach the chair.
    // A chair itself is solid: the final adjacent hop is the only furniture traversal.
    const stops: Stop[] = host ? [{ at: { tx: host.at.tx, ty: host.at.ty + 1 }, face: "up", act: "idle", ms: 650 }] : [];
    if (approach) stops.push({ at: approach, face: seat.facing, act: "idle", ms: 0 });
    this.send(actor, [...stops, sit]);
  }

  step(ms: number): never[] {
    const crowd = new Crowd([...this.staff, ...this.guests.values()].map((actor) => actor.walker));
    for (const actor of this.staff) this.walk(actor, ms, crowd);
    for (const [id, actor] of this.guests) {
      this.walk(actor, ms, crowd);
      if (actor.leaving && actor.stops.length === 1 && sameTile(actor.walker.tile, this.plan.door) && actor.walker.stepLeft <= 0) this.guests.delete(id);
    }
    return [];
  }

  /** Squares to the actor's next stop, or null while there is no way there. A failed route is not an arrival. */
  private pathTo({ walker }: Actor, stop: Stop, crowd: Crowd): Tile[] | null {
    if (sameTile(walker.tile, stop.at)) return [];
    if (this.dining) return stop.hop ? [stop.at] : this.route(walker.tile, stop.at, crowd.taken(walker)) ?? this.route(walker.tile, stop.at);
    if (!stop.hop) return this.route(walker.tile, stop.at);
    return Math.abs(walker.tile.tx - stop.at.tx) + Math.abs(walker.tile.ty - stop.at.ty) === 1 ? [stop.at] : null;
  }

  private walk(actor: Actor, ms: number, crowd: Crowd): void {
    const { walker } = actor;
    const stop = actor.stops[0];
    if (!actor.routed) {
      if (!this.dining) {
        actor.stayed += ms;
        if (actor.stayed < 500) return;
        actor.stayed = 0;
      }
      const path = this.pathTo(actor, stop, crowd);
      if (!path) return;
      walker.path = path;
      actor.routed = true;
    }
    // Idle workers and the waiting line yield to deliveries and departing diners.
    if (this.dining && stop.act === "idle" && !stop.hop && !actor.leaving && makeWay(walker, crowd, this.route)) actor.stayed = 0;
    if (!walkAmong(walker, stop.at, ms, MS_PER_TILE, crowd, this.route)) return;
    if (!sameTile(walker.tile, stop.at)) {
      if (!this.dining) {
        actor.routed = false;
        return;
      }
      actor.stayed += ms;
      if (actor.stayed >= 800 && !crowd.isTaken(stop.at, walker) && !crowd.waitingOn(stop.at, walker).length) {
        actor.routed = false;
        actor.stayed = 0;
      }
      return;
    }
    walker.facing = stop.face;
    actor.stayed += ms;
    if (actor.stops.length > 1 && actor.stayed >= stop.ms) {
      actor.stops = actor.stops.slice(1);
      actor.routed = false;
      actor.stayed = 0;
    }
  }

  view(): { workers: WalkerView[]; customers: WalkerView[] } {
    return { workers: this.staff.map(viewOf), customers: [...this.guests.values()].map(viewOf) };
  }

  laid(): readonly FloorPiece[] {
    return this.pieces;
  }
}

function tileOf(key: string): Tile {
  const [tx, ty] = key.split(",").map(Number);
  return { tx, ty };
}

function viewOf(actor: Actor): WalkerView {
  const { walker, stops } = actor;
  const moving = walker.stepLeft > 0 || walker.path.length > 0;
  const doing: Act = moving ? (stops[0].carrying ? "carry" : "walk") : sameTile(walker.tile, stops[0].at) ? stops[0].act : "idle";
  return {
    id: actor.id,
    sprite: actor.sprite,
    tile: walker.tile,
    from: walker.from,
    stepMs: walker.stepMs,
    stepLeft: walker.stepLeft,
    facing: walker.facing,
    doing,
    carrying: doing === "carry" ? 1 : 0,
    ...(doing === "sit" ? { raise: SEATED_RAISE } : {}),
  };
}
