/**
 * A shift at the restaurant: guests, order tickets, and who does what next. The server and the browser run this
 * same code from the same saved state, so what the player watches is what the server pays.
 *
 * Time is the farm's own clock in ms (`now + offset`, ./clock.ts), so a night slept through still happens here.
 * Nothing ticks. `settleShift` works out everything since the state was last saved.
 *
 * One ticket per guest: Created, Prepping, Cooking, Plated, Served, Cleared (`ticketStatus`). A cook, server or
 * host takes the oldest thing waiting for their job. The player can take over any kitchen step at a station.
 * That claim always runs out by itself, so a closed tab puts the ticket back in the queue and nothing sticks.
 *
 * WHILE THE PLAYER IS THERE (`presentUntil`, a short lease their browser renews) tickets are played out one step
 * at a time. AWAY FROM THE ROOM no tickets are kept: guests are served at the rate the crew can manage per game
 * hour, from the same fridge. When the lease runs out, plates on the go are finished at ordinary quality.
 *
 * Ingredients leave the fridge the moment a guest orders, so a dish that has run out can't be ordered.
 */

import { hashString, mulberry32 } from "@/lib/seeded-random";
import { STORE_SHOPPERS, storePerson } from "@/lib/stackacres-td/store-cast";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS } from "./clock";
import { hourlyWage, workRate } from "./grocery-crew";
import type { CookStep } from "./restaurant-cooking";
import { MAX_SEATS, missingToOpen, type RestaurantPlan } from "./restaurant-layout";
import { dishPrice, platesLeft, takeIngredients, type DishId, type Fridge, type RestaurantMenu, type ShiftId, type Venue } from "./restaurant-menu";

export const STAFF_ROLES = ["host", "cook", "server"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export function isStaffRole(value: string): value is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(value);
}
export interface RestaurantHire {
  name: string;
  role: StaffRole;
}

export const ROLE_LABELS: Readonly<Record<StaffRole, { one: string; does: string }>> = {
  host: { one: "Host", does: "Meets guests and shows them to a table." },
  cook: { one: "Cook", does: "Chops, cooks and plates." },
  server: { one: "Server", does: "Takes plates out and clears them away." },
};

export const SHIFTS: Readonly<Record<ShiftId, { label: string; opens: number; closes: number; guests: number }>> = {
  lunch: { label: "Lunch", opens: 11, closes: 14, guests: 10 },
  dinner: { label: "Dinner", opens: 17, closes: 22, guests: 18 },
};

export const BAKERY_SHIFTS: typeof SHIFTS = {
  lunch: { label: "Breakfast", opens: 6, closes: 10, guests: 12 },
  dinner: { label: "Tea", opens: 12, closes: 16, guests: 14 },
};

export const hoursFor = (venue?: Venue) => venue === "bakery" ? BAKERY_SHIFTS : SHIFTS;

/** The seats a new room starts with. Each one past these brings another guest to both shifts. */
export const STARTING_SEATS = 4;

/** How many come to eat in one shift at a room with this many seats. */
export function guestsFor(shift: ShiftId, seats: number, venue?: Venue): number {
  return hoursFor(venue)[shift].guests + Math.max(0, Math.min(seats, MAX_SEATS) - STARTING_SEATS);
}

export const SERVICE = {
  /** How long each step takes an ordinary worker. */
  ms: { seat: 3_000, prep: 4_500, cook: 6_500, plate: 2_500, serve: 5_000, eat: 9_000, clear: 2_500 },
  /** With nobody hired for it, guests seat themselves and fetch their own plates, this much slower. */
  selfServe: 2,
  /** A guest at the door with no table gives up after this, and one waiting on food after this. */
  doorPatience: 25_000,
  foodPatience: 80_000,
  /** The player's hold on a station, and how long being in the room lasts without word from the browser. */
  lockMs: 14_000,
  carryMs: 25_000,
  presentMs: 45_000,
  /** Perfect cooking on all three steps adds this much to the bill. */
  qualityBonus: 0.3,
  /** Tips: each point of ambiance adds half a percent of the bill, up to the most. */
  tipPerAmbiance: 0.005,
  tipMax: 0.25,
  /** The till holds this many game days of takings (24 real hours). */
  tillDays: 96,
  /** An unwatched crew runs a little under its best. */
  awayPace: 0.85,
} as const;

export const EMPLOYEE_PATIENCE = 180_000;
export const MAX_PAID_ORDERS = 6;
export const ORDER_WAGE = 35;
export const QUALITY_TIP = 25;

function orderQuality({ prep = 0, cook = 0, plate = 0 }: Ticket["scores"]) {
  return (prep + cook + plate) / 3;
}

export function orderWage(ticket: Ticket) {
  return ORDER_WAGE + Math.round(QUALITY_TIP * orderQuality(ticket.scores));
}

export const YOU = "you";
/** Marks a step guests do for themselves because nobody is hired for it. */
export const SELF = "self";

export type TicketStep = CookStep | "serve" | "eat" | "clear";
export type TicketStatus = "created" | "prepping" | "cooking" | "plated" | "served" | "cleared";

export interface Ticket {
  /** Game day and guest number. */
  id: string;
  guest: string;
  /** The chair they sit on. */
  seat: string;
  dish: DishId;
  step: TicketStep;
  /** Who has the step: a member of staff, YOU, SELF, or nobody yet. */
  by: string | null;
  /** When the step was claimed, or began waiting. */
  from: number;
  /** When a claimed step is done (for YOU, when the hold runs out). */
  until: number | null;
  orderedAt: number;
  /** How the player did on the steps they took, 0 to 1. */
  scores: Partial<Record<CookStep, number>>;
}

/** A ready plate can be collected by the player, including during self-service. */
export function plateToPickUp(tickets: readonly Ticket[]): Ticket | undefined {
  return tickets.find((ticket) => ticket.step === "serve" && (ticket.by === null || ticket.by === SELF));
}

export function carriedPlate(tickets: readonly Ticket[]): Ticket | undefined {
  return tickets.find((ticket) => ticket.step === "serve" && ticket.by === YOU);
}

export interface WaitingGuest {
  id: string;
  guest: string;
  since: number;
  seat: string | null;
  by: string | null;
  until: number | null;
}

export interface Shift {
  venue?: Venue;
  /** Employer-provided orders have no access to the owner's stock or staff. */
  employee?: { day: number; orders: number };
  /** Settled up to here, in farm ms. */
  at: number;
  presentUntil: number;
  waiting: WaitingGuest[];
  tickets: Ticket[];
  /** Away from the room: when the crew is next free to take a guest. */
  busyUntil: number;
  /** Since the till was last emptied. */
  served: number;
  lost: number;
}

export interface ShiftTill {
  takings: number;
  wages: number;
  /** When it was last emptied, in farm ms. */
  openedAt: number;
}

export interface ShiftInput {
  seed: number;
  plan: RestaurantPlan;
  staff: readonly RestaurantHire[];
  menu: RestaurantMenu;
}
export interface ShiftState {
  shift: Shift;
  fridge: Fridge;
  till: ShiftTill;
}

export function freshShift(at: number): Shift {
  return { at, presentUntil: 0, waiting: [], tickets: [], busyUntil: 0, served: 0, lost: 0 };
}

export function ticketStatus(ticket: Pick<Ticket, "step" | "by">): TicketStatus {
  switch (ticket.step) {
    case "prep": return ticket.by ? "prepping" : "created";
    case "cook": return ticket.by ? "cooking" : "prepping";
    case "plate": return "cooking";
    case "serve": return "plated";
    case "eat": return "served";
    case "clear": return ticket.by ? "cleared" : "served";
  }
}

/** The shift running at this farm time, or null between them. */
export function shiftAt(farmMs: number, venue?: Venue): ShiftId | null {
  const hour = (((farmMs % STACKACRES_DAY_MS) + STACKACRES_DAY_MS) % STACKACRES_DAY_MS) / STACKACRES_HOUR_MS;
  const { lunch, dinner } = hoursFor(venue);
  return hour >= lunch.opens && hour < lunch.closes ? "lunch" : hour >= dinner.opens && hour < dinner.closes ? "dinner" : null;
}

export interface Arrival {
  id: string;
  guest: string;
  at: number;
  /** Decides what they pick off the menu, 0 to 1. */
  taste: number;
  shift: ShiftId;
}

/** Spreads any number of extra guests evenly through a shift without moving the ones already there. */
const GOLDEN = 0.618_033_988_749_895;

/**
 * Everyone who comes to eat on one game day, in order. The same day always brings the same people. More seats add
 * guests between them and never move anyone's time, so a room changed mid-shift counts nobody twice or not at all.
 */
export function arrivalsOn(seed: number, day: number, seats: number, venue?: Venue): Arrival[] {
  const people = mulberry32(hashString(`restaurant:${seed}:${day}`));
  const guests = [...STORE_SHOPPERS];
  for (let i = guests.length - 1; i > 0; i--) {
    const j = Math.floor(people() * (i + 1));
    [guests[i], guests[j]] = [guests[j], guests[i]];
  }
  const out: Arrival[] = [];
  for (const shift of ["lunch", "dinner"] as const) {
    // A stream of its own, so how many seats there are never changes what a guest orders.
    const random = mulberry32(hashString(`restaurant:${seed}:${day}:${shift}`));
    const { opens, closes, guests: base } = hoursFor(venue)[shift];
    const count = guestsFor(shift, seats, venue);
    // The last guests come in half an hour before closing.
    const span = (closes - opens - 0.5) * STACKACRES_HOUR_MS;
    const first = shift === "lunch" ? 0 : guests.length / 2;
    const coming: Arrival[] = [];
    for (let i = 0; i < count; i++) {
      const jitter = random();
      const into = i < base ? ((i + jitter * 0.8) / base) * span : (((i - base + 1) * GOLDEN) % 1) * span;
      coming.push({
        id: `${day}-${shift}-${i}`,
        guest: guests[(first + i) % guests.length],
        at: Math.round(day * STACKACRES_DAY_MS + opens * STACKACRES_HOUR_MS + into),
        taste: random(),
        shift,
      });
    }
    out.push(...coming.sort((a, b) => a.at - b.at));
  }
  return out;
}

const COOK_MS = SERVICE.ms.prep + SERVICE.ms.cook + SERVICE.ms.plate;

const crewFor = (staff: readonly RestaurantHire[], role: StaffRole) => staff.filter((hire) => hire.role === role);
export function paceOf(name: string, role: StaffRole): number {
  const person = storePerson(name);
  if (!person) return 1;
  // Use kitchen hands for a cook and walking speed for floor service.
  const job = role === "cook" ? "cashier" : role === "server" ? "stocker" : "produce";
  return workRate({ ...person, job });
}

/** Guests an unwatched crew can feed in one game hour, and what holds it to that. */
export function crewPace({ plan, staff }: Pick<ShiftInput, "plan" | "staff">): { perHour: number; heldBy: StaffRole | "stoves" | "seats" | "closed" } {
  const cooks = crewFor(staff, "cook");
  if (missingToOpen(plan).length > 0) return { perHour: 0, heldBy: "closed" };
  if (cooks.length === 0) return { perHour: 0, heldBy: "cook" };
  const total = (role: StaffRole) => crewFor(staff, role).reduce((sum, hire) => sum + paceOf(hire.name, role), 0) || 1 / SERVICE.selfServe;
  const limits = [
    { heldBy: "cook" as const, perHour: (STACKACRES_HOUR_MS / COOK_MS) * total("cook") },
    { heldBy: "stoves" as const, perHour: (STACKACRES_HOUR_MS / SERVICE.ms.cook) * plan.stoves.length },
    { heldBy: "server" as const, perHour: (STACKACRES_HOUR_MS / (SERVICE.ms.serve + SERVICE.ms.clear)) * total("server") },
    { heldBy: "host" as const, perHour: (STACKACRES_HOUR_MS / SERVICE.ms.seat) * total("host") },
    { heldBy: "seats" as const, perHour: (STACKACRES_HOUR_MS / (COOK_MS + SERVICE.ms.serve + SERVICE.ms.eat + SERVICE.ms.clear)) * plan.seats.length },
  ];
  const least = limits.reduce((a, b) => (b.perHour < a.perHour ? b : a));
  return { perHour: least.perHour * SERVICE.awayPace, heldBy: least.heldBy };
}

/** The wages for one game hour with the doors open. A worker earns their usual hourly wage for a day, all of it paid over the eight open hours. */
export function wagesPerOpenHour(staff: readonly RestaurantHire[]): number {
  const open = SHIFTS.lunch.closes - SHIFTS.lunch.opens + SHIFTS.dinner.closes - SHIFTS.dinner.opens;
  const perDay = staff.reduce((sum, hire) => {
    const person = storePerson(hire.name);
    return sum + (person ? hourlyWage(person) : 0);
  }, 0) * (STACKACRES_DAY_MS / 3_600_000);
  return perDay / open;
}

export function tipRate(ambiance: number): number {
  return Math.min(SERVICE.tipMax, ambiance * SERVICE.tipPerAmbiance);
}

/** What a finished ticket pays: the plate, more for good cooking, and a tip that shrinks with a slow kitchen. */
export function ticketPay(ticket: Pick<Ticket, "dish" | "scores">, ambiance: number, waitedMs: number): number {
  const quality = orderQuality(ticket.scores);
  const bill = Math.round(dishPrice(ticket.dish) * (1 + SERVICE.qualityBonus * quality));
  const patience = 1 - Math.max(0, Math.min(1, (waitedMs - 25_000) / 45_000));
  return bill + Math.round(bill * tipRate(ambiance) * patience);
}

/** What a guest orders: something on this shift's menu the fridge can still make. */
export function pickDish(menu: readonly DishId[], fridge: Fridge, taste: number): DishId | null {
  const on = menu.filter((dish) => platesLeft(fridge, dish) > 0);
  return on.length > 0 ? on[Math.min(on.length - 1, Math.floor(taste * on.length))] : null;
}

/** The state as of `now`. Pure, and the same in one jump or many. */
export function settleShift(state: ShiftState, input: ShiftInput, now: number): ShiftState {
  const { shift } = state;
  if (now <= shift.at) return state;
  // A paid order is a single guest. Only delivering it in person earns wages.
  if (shift.employee) {
    const tickets = shift.tickets.flatMap((ticket): Ticket[] => {
      if (ticket.step === "eat") return (ticket.until ?? 0) > now ? [ticket] : [];
      if (now >= ticket.orderedAt + EMPLOYEE_PATIENCE) return [];
      if (ticket.until !== null && ticket.until <= now) return [{ ...ticket, by: null, from: ticket.until, until: null }];
      return [ticket];
    });
    return { ...state, shift: { ...shift, tickets, at: now } };
  }
  const run = new Run(state, input);
  if (missingToOpen(input.plan).length > 0) {
    run.closeOut();
    return run.done(now);
  }
  const end = Math.min(now, state.till.openedAt + SERVICE.tillDays * STACKACRES_DAY_MS);
  if (end > shift.at) {
    const watched = Math.min(end, shift.presentUntil);
    if (watched > shift.at) run.live(shift.at, watched);
    if (end > Math.max(shift.at, shift.presentUntil)) {
      run.closeOut();
      run.away(Math.max(shift.at, shift.presentUntil), end);
    }
    run.payWages(shift.at, end);
  }
  // A full till shuts the doors.
  if (end < now) run.closeOut();
  return run.done(now);
}

class Run {
  private waiting: WaitingGuest[];
  private tickets: Ticket[];
  private fridge: Fridge;
  private readonly till: ShiftTill;
  private served: number;
  private lost: number;
  private busyUntil: number;

  constructor(private readonly was: ShiftState, private readonly input: ShiftInput) {
    this.waiting = was.shift.waiting.map((guest) => ({ ...guest }));
    this.tickets = was.shift.tickets.map((ticket) => ({ ...ticket, scores: { ...ticket.scores } }));
    this.fridge = was.fridge;
    this.till = { ...was.till };
    this.served = was.shift.served;
    this.lost = was.shift.lost;
    this.busyUntil = was.shift.busyUntil;
  }

  done(at: number): ShiftState {
    return {
      shift: { ...this.was.shift, at, waiting: this.waiting, tickets: this.tickets, busyUntil: this.busyUntil, served: this.served, lost: this.lost },
      fridge: this.fridge,
      till: this.till,
    };
  }

  private arrivals(from: number, to: number): Arrival[] {
    const out: Arrival[] = [];
    for (let day = Math.floor(from / STACKACRES_DAY_MS); day <= Math.floor(to / STACKACRES_DAY_MS); day++) {
      for (const arrival of arrivalsOn(this.input.seed, day, this.input.plan.seats.length, this.was.shift.venue)) if (arrival.at > from && arrival.at <= to) out.push(arrival);
    }
    return out;
  }

  payWages(from: number, to: number): void {
    let open = 0;
    for (let day = Math.floor(from / STACKACRES_DAY_MS); day <= Math.floor(to / STACKACRES_DAY_MS); day++) {
      for (const { opens, closes } of Object.values(hoursFor(this.was.shift.venue))) {
        const start = day * STACKACRES_DAY_MS + opens * STACKACRES_HOUR_MS;
        open += Math.max(0, Math.min(to, start + (closes - opens) * STACKACRES_HOUR_MS) - Math.max(from, start));
      }
    }
    this.till.wages += wagesPerOpenHour(this.input.staff) * (open / STACKACRES_HOUR_MS);
  }

  private pay(ticket: Ticket, waited: number): void {
    this.till.takings += ticketPay(ticket, this.input.plan.ambiance, waited);
    this.served += 1;
  }

  /** The player has gone: finish what is on the go at ordinary quality, and send off anyone nobody can feed. */
  closeOut(): void {
    const canCook = crewFor(this.input.staff, "cook").length > 0;
    for (const ticket of this.tickets) {
      if (ticket.step === "clear") continue;
      if (canCook || ticket.step === "serve" || ticket.step === "eat") this.pay(ticket, 0);
      else this.lost += 1;
    }
    this.lost += this.waiting.length;
    this.tickets = [];
    this.waiting = [];
  }

  /** Nobody watching: guests are fed one after another at the crew's pace per game hour. */
  away(from: number, to: number): void {
    const { perHour } = crewPace(this.input);
    const each = perHour > 0 ? STACKACRES_HOUR_MS / perHour : Infinity;
    for (const guest of this.arrivals(from, to)) {
      const dish = each === Infinity || this.busyUntil - guest.at > SERVICE.doorPatience ? null : pickDish(this.input.menu[guest.shift], this.fridge, guest.taste);
      const left = dish && takeIngredients(this.fridge, dish);
      if (!dish || !left) {
        this.lost += 1;
        continue;
      }
      this.fridge = left;
      this.till.takings += ticketPay({ dish, scores: {} }, this.input.plan.ambiance, Math.max(0, this.busyUntil - guest.at) + COOK_MS);
      this.served += 1;
      this.busyUntil = Math.max(this.busyUntil, guest.at) + each;
    }
  }

  /** The room played out step by step, from one thing happening to the next. */
  live(from: number, to: number): void {
    const coming = this.arrivals(from, to);
    let t = from;
    for (;;) {
      this.handOut(t);
      const next = Math.min(
        coming[0]?.at ?? Infinity,
        ...this.tickets.map((ticket) => ticket.until ?? (ticket.step === "clear" ? Infinity : ticket.orderedAt + SERVICE.foodPatience)),
        ...this.waiting.map((guest) => guest.until ?? guest.since + SERVICE.doorPatience),
      );
      if (next > to) return;
      t = Math.max(t, next);
      while (coming[0] && coming[0].at <= t) {
        const { id, guest, at } = coming.shift()!;
        this.waiting.push({ id, guest, since: at, seat: null, by: null, until: null });
      }
      for (const guest of [...this.waiting]) {
        if (guest.until !== null && guest.until <= t) this.order(guest, t);
        else if (guest.until === null && guest.since + SERVICE.doorPatience <= t) this.leave(guest);
      }
      for (const ticket of [...this.tickets]) {
        if (ticket.until !== null && ticket.until <= t) this.finish(ticket, t);
        else if (ticket.until === null && ticket.step !== "clear" && ticket.orderedAt + SERVICE.foodPatience <= t) {
          this.tickets = this.tickets.filter((other) => other !== ticket);
          this.lost += 1;
        }
      }
    }
  }

  private leave(guest: WaitingGuest): void {
    this.waiting = this.waiting.filter((other) => other !== guest);
    this.lost += 1;
  }

  /** Sat down: they order, and the ingredients leave the fridge there and then. */
  private order(guest: WaitingGuest, t: number): void {
    const day = Number(guest.id.slice(0, guest.id.indexOf("-")));
    const arrival = arrivalsOn(this.input.seed, day, this.input.plan.seats.length, this.was.shift.venue).find((other) => other.id === guest.id);
    const dish = arrival ? pickDish(this.input.menu[arrival.shift], this.fridge, arrival.taste) : null;
    const left = dish && takeIngredients(this.fridge, dish);
    if (!dish || !left || guest.seat === null) return this.leave(guest);
    this.fridge = left;
    this.waiting = this.waiting.filter((other) => other !== guest);
    this.tickets.push({ id: guest.id, guest: guest.guest, seat: guest.seat, dish, step: "prep", by: null, from: t, until: null, orderedAt: t, scores: {} });
  }

  private finish(ticket: Ticket, t: number): void {
    // The player's hold ran out: back in the queue, nothing done.
    if (ticket.by === YOU) {
      Object.assign(ticket, { by: null, from: t, until: null });
      return;
    }
    if (ticket.step === "clear") {
      this.tickets = this.tickets.filter((other) => other !== ticket);
      return;
    }
    if (ticket.step === "eat") this.pay(ticket, ticket.from - ticket.orderedAt);
    advanceTicket(ticket, t);
  }

  private handOut(t: number): void {
    const { plan, staff } = this.input;
    const busy = new Set([...this.tickets.map((ticket) => ticket.by), ...this.waiting.map((guest) => guest.by)]);
    const free = (role: StaffRole) => crewFor(staff, role).filter((hire) => !busy.has(hire.name));
    const claim = (task: { by: string | null; until: number | null }, name: string, ms: number) => {
      task.by = name;
      task.until = t + Math.round(name === SELF ? ms * SERVICE.selfServe : ms / paceOf(name, staff.find((hire) => hire.name === name)!.role));
      if (name !== SELF) busy.add(name);
    };

    const taken = new Set([...this.tickets.map((ticket) => ticket.seat), ...this.waiting.map((guest) => guest.seat)]);
    const hosted = crewFor(staff, "host").length > 0;
    for (const guest of this.waiting) {
      if (guest.by !== null) continue;
      const seat = plan.seats.find((s) => !taken.has(s.id));
      const who = hosted ? free("host")[0]?.name : SELF;
      if (!seat || !who) break;
      guest.seat = seat.id;
      taken.add(seat.id);
      claim(guest, who, SERVICE.ms.seat);
    }

    const waitingFor = (step: TicketStep) => this.tickets.filter((ticket) => ticket.step === step && ticket.by === null);
    for (const step of ["plate", "cook", "prep"] as const) {
      for (const ticket of waitingFor(step)) {
        const cook = free("cook")[0];
        if (!cook || !stationFree(this.tickets, step, plan)) break;
        claim(ticket, cook.name, SERVICE.ms[step]);
        ticket.from = t;
      }
    }

    const serving = crewFor(staff, "server").length > 0;
    for (const step of ["serve", "clear"] as const) {
      for (const ticket of waitingFor(step)) {
        const who = serving ? free("server")[0]?.name : SELF;
        if (!who) break;
        claim(ticket, who, SERVICE.ms[step]);
        ticket.from = t;
      }
    }
  }
}

/** Move a ticket on to its next step. Eating starts by itself; everything else waits for somebody. */
export function advanceTicket(ticket: Ticket, t: number): void {
  const order: readonly TicketStep[] = ["prep", "cook", "plate", "serve", "eat", "clear"];
  ticket.step = order[order.indexOf(ticket.step) + 1];
  ticket.by = null;
  ticket.from = t;
  ticket.until = ticket.step === "eat" ? t + SERVICE.ms.eat : null;
}

/** Stations of a kind. With no prep board, chopping is done at the pass-through counter. */
export function stationsFor(plan: RestaurantPlan, step: CookStep): RestaurantPlan["stoves"] {
  if (step === "cook") return plan.stoves;
  return step === "prep" && plan.prep.length > 0 ? plan.prep : plan.pass;
}

/** Whether there is a station nobody is at for this step. */
export function stationFree(tickets: readonly Ticket[], step: CookStep, plan: RestaurantPlan): boolean {
  const stations = stationsFor(plan, step);
  const steps: readonly CookStep[] = plan.prep.length === 0 && step !== "cook" ? ["prep", "plate"] : [step];
  return tickets.filter((ticket) => ticket.by !== null && (steps as readonly TicketStep[]).includes(ticket.step)).length < stations.length;
}

/** The ticket the player gets at a station: one nobody has first, then one to take over from a cook, oldest first. */
export function ticketFor(tickets: readonly Ticket[], step: CookStep, plan: RestaurantPlan): Ticket | null {
  const here = tickets.filter((ticket) => ticket.step === step && ticket.by !== YOU);
  const open = here.find((ticket) => ticket.by === null);
  if (open && stationFree(tickets, step, plan)) return open;
  return here.find((ticket) => ticket.by !== null) ?? null;
}

/** The round a claimed step plays: new every time it is taken up, and the same for the server and the browser. */
export function cookSeed(seed: number, ticket: Pick<Ticket, "id" | "step" | "from">): number {
  return hashString(`cook:${seed}:${ticket.id}:${ticket.step}:${ticket.from}`);
}
