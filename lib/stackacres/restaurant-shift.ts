/**
 * A shift at the restaurant. The server and the browser run this same code from the same saved state, so what the
 * player watches is what the server pays.
 */

import { hashString, mulberry32 } from "@/lib/seeded-random";
import { STORE_SHOPPERS, storePerson } from "@/lib/stackacres-td/store-cast";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS } from "./clock";
import { hourlyWage, workRate } from "./grocery-crew";
import type { Bake, BakeryVisit, Recipe } from "./bakery";
import type { ChefBook } from "./restaurant-chef";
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

const SHIFTS: Readonly<Record<ShiftId, { label: string; opens: number; closes: number; guests: number }>> = {
  lunch: { label: "Lunch", opens: 11, closes: 14, guests: 10 },
  dinner: { label: "Dinner", opens: 17, closes: 22, guests: 18 },
};

const BAKERY_SHIFTS: typeof SHIFTS = {
  lunch: { label: "Breakfast", opens: 6, closes: 10, guests: 6 },
  dinner: { label: "Tea", opens: 12, closes: 16, guests: 7 },
};

export const hoursFor = (venue?: Venue) => venue === "bakery" ? BAKERY_SHIFTS : SHIFTS;

const STARTING_SEATS = 4;

export function guestsFor(shift: ShiftId, seats: number, venue?: Venue): number {
  // Extra café chairs do not turn the bakery into continuous restaurant service.
  if (venue === "bakery") return hoursFor(venue)[shift].guests;
  return hoursFor(venue)[shift].guests + Math.max(0, Math.min(seats, MAX_SEATS) - STARTING_SEATS);
}

export const SERVICE = {
  ms: { seat: 3_000, prep: 4_500, cook: 6_500, plate: 2_500, serve: 5_000, eat: 9_000, clear: 2_500 },
  pickupMs: 1_000,
  selfServe: 2,
  doorPatience: 25_000,
  foodPatience: 80_000,
  lockMs: 14_000,
  carryMs: 25_000,
  presentMs: 45_000,
  qualityBonus: 0.3,
  tipPerAmbiance: 0.005,
  tipMax: 0.25,
  tillDays: 96,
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
const SELF = "self";

type TicketStep = CookStep | "serve" | "eat" | "clear";
export type TicketStatus = "created" | "prepping" | "cooking" | "plated" | "served" | "cleared";

export interface Ticket {
  id: string;
  guest: string;
  seat: string;
  dish: DishId;
  step: TicketStep;
  by: string | null;
  from: number;
  until: number | null;
  orderedAt: number;
  scores: Partial<Record<CookStep, number>>;
  bake?: Bake;
}

export function plateToPickUp(tickets: readonly Ticket[]): Ticket | undefined {
  return tickets.find((ticket) => ticket.step === "serve" && (ticket.by === null || ticket.by === SELF));
}

export function carriedPlate(tickets: readonly Ticket[]): Ticket | undefined {
  return tickets.find((ticket) => ticket.step === "serve" && ticket.by === YOU);
}

interface WaitingGuest {
  id: string;
  guest: string;
  since: number;
  seat: string | null;
  by: string | null;
  until: number | null;
}

export interface Shift {
  chef?: ChefBook;
  venue?: Venue;
  recipes?: Recipe[];
  display?: Recipe[];
  /** Prepared pickups in this till. Older tills with unattributed sales stay unsplit until collection. */
  caseSales?: { count: number; takings: number };
  regulars?: BakeryVisit[];
  /** A public kitchen save. An offer alone reserves no order. Older saves have no job flag. */
  employee?: { day: number; orders: number; job?: "visitor" | "offered" | "hired" };
  at: number;
  presentUntil: number;
  waiting: WaitingGuest[];
  tickets: Ticket[];
  busyUntil: number;
  served: number;
  lost: number;
  /** Why the lost ones left. Older tills with unexplained losses stay without it until collection. */
  hungry?: Hungry;
}

export interface Hungry {
  /** The fridge could make nothing on the menu. */
  food: number;
  /** They waited too long, or the doors shut on them. */
  slow: number;
  /** Came while the menu was empty. */
  menu?: number;
  /** Came while the owner was out and nobody was hired to cook. */
  cook?: number;
}

export interface ShiftTill {
  takings: number;
  wages: number;
  openedAt: number;
}

export interface ShiftInput {
  seed: number;
  plan: RestaurantPlan;
  staff: readonly RestaurantHire[];
  menu: RestaurantMenu;
}
interface ShiftState {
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

export function shiftAt(farmMs: number, venue?: Venue): ShiftId | null {
  const hour = (((farmMs % STACKACRES_DAY_MS) + STACKACRES_DAY_MS) % STACKACRES_DAY_MS) / STACKACRES_HOUR_MS;
  const { lunch, dinner } = hoursFor(venue);
  return hour >= lunch.opens && hour < lunch.closes ? "lunch" : hour >= dinner.opens && hour < dinner.closes ? "dinner" : null;
}

interface Arrival {
  id: string;
  guest: string;
  at: number;
  taste: number;
  shift: ShiftId;
}

const GOLDEN = 0.618_033_988_749_895;

/** The same day always brings the same people. */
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
    const span = (closes - opens - 0.5) * STACKACRES_HOUR_MS;
    const first = shift === "lunch" ? 0 : guests.length / 2;
    const coming: Arrival[] = [];
    for (let i = 0; i < count; i++) {
      const jitter = random();
      const into = venue === "bakery" ? ((i + jitter * 0.25) / count) * span : i < base ? ((i + jitter * 0.8) / base) * span : (((i - base + 1) * GOLDEN) % 1) * span;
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
  const job = role === "cook" ? "cashier" : role === "server" ? "stocker" : "produce";
  return workRate({ ...person, job });
}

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

/** The crew's wages for a real hour, averaged over open and closed hours. */
export function wagesPerRealHour(staff: readonly RestaurantHire[]): number {
  return staff.reduce((sum, hire) => {
    const person = storePerson(hire.name);
    return sum + (person ? hourlyWage(person) : 0);
  }, 0);
}

export function wagesPerOpenHour(staff: readonly RestaurantHire[], venue?: Venue): number {
  const { lunch, dinner } = hoursFor(venue);
  const open = lunch.closes - lunch.opens + dinner.closes - dinner.opens;
  return (wagesPerRealHour(staff) * (STACKACRES_DAY_MS / 3_600_000)) / open;
}

export function tipRate(ambiance: number): number {
  return Math.min(SERVICE.tipMax, ambiance * SERVICE.tipPerAmbiance);
}

export function ticketPay(ticket: Pick<Ticket, "dish" | "scores">, ambiance: number, waitedMs: number): number {
  const quality = orderQuality(ticket.scores);
  const bill = Math.round(dishPrice(ticket.dish) * (1 + SERVICE.qualityBonus * quality));
  const patience = 1 - Math.max(0, Math.min(1, (waitedMs - 25_000) / 45_000));
  return bill + Math.round(bill * tipRate(ambiance) * patience);
}

export function pickDish(menu: readonly DishId[], fridge: Fridge, taste: number): DishId | null {
  const on = menu.filter((dish) => platesLeft(fridge, dish) > 0);
  return on.length > 0 ? on[Math.min(on.length - 1, Math.floor(taste * on.length))] : null;
}

export function settleShift(state: ShiftState, input: ShiftInput, now: number): ShiftState {
  const { shift } = state;
  if (now <= shift.at) return state;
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
  if (end < now) run.closeOut();
  return run.done(now);
}

/** Three out of four bakery customers prefer takeaway. They queue for the counter when it is full. */
export function guestSpot(plan: RestaurantPlan, order: number, taken: ReadonlySet<string | null>) {
  const available = plan.seats.filter((seat) => !taken.has(seat.id));
  if (order % 4 !== 3 && plan.seats.some((seat) => seat.pickup)) return available.find((seat) => seat.pickup);
  return available.find((seat) => !seat.pickup) ?? available[0];
}

class Run {
  private waiting: WaitingGuest[];
  private tickets: Ticket[];
  private fridge: Fridge;
  private readonly till: ShiftTill;
  private readonly display: Recipe[];
  private readonly caseSales: Shift["caseSales"];
  private served: number;
  private lost: number;
  private readonly hungry: Shift["hungry"];
  private busyUntil: number;

  constructor(private readonly was: ShiftState, private readonly input: ShiftInput) {
    this.waiting = was.shift.waiting.map((guest) => ({ ...guest }));
    this.tickets = was.shift.tickets.map((ticket) => ({ ...ticket, scores: { ...ticket.scores } }));
    this.fridge = was.fridge;
    this.till = { ...was.till };
    this.display = [...(was.shift.display ?? [])];
    if (was.shift.venue === "bakery") {
      if (was.shift.caseSales) this.caseSales = { ...was.shift.caseSales };
      else if (!was.shift.served && !was.till.takings) this.caseSales = { count: 0, takings: 0 };
    }
    this.served = was.shift.served;
    this.lost = was.shift.lost;
    if (was.shift.hungry) this.hungry = { ...was.shift.hungry };
    else if (!was.shift.lost) this.hungry = { food: 0, slow: 0 };
    this.busyUntil = was.shift.busyUntil;
  }

  done(at: number): ShiftState {
    return {
      shift: {
        ...this.was.shift,
        ...(this.was.shift.display && { display: this.display }),
        ...(this.caseSales && { caseSales: this.caseSales }),
        at, waiting: this.waiting, tickets: this.tickets, busyUntil: this.busyUntil, served: this.served, lost: this.lost,
        ...(this.hungry && { hungry: this.hungry }),
      },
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
    this.till.wages += wagesPerOpenHour(this.input.staff, this.was.shift.venue) * (open / STACKACRES_HOUR_MS);
  }

  private lose(why: keyof Hungry, guests = 1): void {
    this.lost += guests;
    if (this.hungry) this.hungry[why] = (this.hungry[why] ?? 0) + guests;
  }

  private pay(ticket: Ticket, waited: number): void {
    this.till.takings += ticketPay(ticket, this.input.plan.ambiance, waited);
    this.served += 1;
  }

  closeOut(): void {
    const canCook = crewFor(this.input.staff, "cook").length > 0;
    for (const ticket of this.tickets) {
      if (ticket.step === "clear") continue;
      if (canCook || ticket.step === "serve" || ticket.step === "eat") this.pay(ticket, 0);
      else this.lose("slow");
    }
    this.lose("slow", this.waiting.length);
    this.tickets = [];
    this.waiting = [];
  }

  // Case stock has already consumed ingredients. One sale replaces one pickup order.
  private sellFromCase(arrival: Arrival): boolean {
    if (!this.display.length || this.was.shift.venue !== "bakery") return false;
    const i = this.display.findIndex(({ dish }) => this.input.menu[arrival.shift].includes(dish));
    if (i < 0) return false;
    const [sold] = this.display.splice(i, 1);
    const price = dishPrice(sold.dish);
    this.till.takings += price;
    if (this.caseSales) {
      this.caseSales.count += 1;
      this.caseSales.takings += price;
    }
    this.served += 1;
    return true;
  }

  away(from: number, to: number): void {
    const { perHour } = crewPace(this.input);
    const each = perHour > 0 ? STACKACRES_HOUR_MS / perHour : Infinity;
    for (const guest of this.arrivals(from, to)) {
      if (this.display.length && Number(guest.id.split("-").at(-1)) % 4 !== 3 && this.sellFromCase(guest)) continue;
      if (each === Infinity || this.busyUntil - guest.at > SERVICE.doorPatience) {
        this.lose(this.input.staff.some((hire) => hire.role === "cook") ? "slow" : "cook");
        continue;
      }
      const dish = pickDish(this.input.menu[guest.shift], this.fridge, guest.taste);
      const left = dish && takeIngredients(this.fridge, dish);
      if (!dish || !left) {
        this.lose(this.input.menu[guest.shift].length > 0 ? "food" : "menu");
        continue;
      }
      this.fridge = left;
      this.till.takings += ticketPay({ dish, scores: {} }, this.input.plan.ambiance, Math.max(0, this.busyUntil - guest.at) + COOK_MS);
      this.served += 1;
      this.busyUntil = Math.max(this.busyUntil, guest.at) + each;
    }
  }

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
        else if (guest.until === null && guest.since + SERVICE.doorPatience <= t) this.leave(guest, "slow");
      }
      for (const ticket of [...this.tickets]) {
        if (ticket.until !== null && ticket.until <= t) this.finish(ticket, t);
        else if (ticket.until === null && ticket.step !== "clear" && ticket.orderedAt + SERVICE.foodPatience <= t) {
          this.tickets = this.tickets.filter((other) => other !== ticket);
          this.lose("slow");
        }
      }
    }
  }

  private leave(guest: WaitingGuest, why: keyof Hungry): void {
    this.waiting = this.waiting.filter((other) => other !== guest);
    this.lose(why);
  }

  private order(guest: WaitingGuest, t: number): void {
    const day = Number(guest.id.slice(0, guest.id.indexOf("-")));
    const arrival = arrivalsOn(this.input.seed, day, this.input.plan.seats.length, this.was.shift.venue).find((other) => other.id === guest.id);
    if (arrival && this.display.length && this.input.plan.seats.some(s => s.id === guest.seat && s.pickup) && this.sellFromCase(arrival)) {
      this.waiting = this.waiting.filter(other => other !== guest);
      return;
    }
    const dish = arrival ? pickDish(this.input.menu[arrival.shift], this.fridge, arrival.taste) : null;
    const left = dish && takeIngredients(this.fridge, dish);
    if (!dish || !left || guest.seat === null) return this.leave(guest, arrival && this.input.menu[arrival.shift].length === 0 ? "menu" : "food");
    this.fridge = left;
    this.waiting = this.waiting.filter((other) => other !== guest);
    this.tickets.push({ id: guest.id, guest: guest.guest, seat: guest.seat, dish, step: "prep", by: null, from: t, until: null, orderedAt: t, scores: {} });
  }

  private finish(ticket: Ticket, t: number): void {
    if (ticket.by === YOU) {
      Object.assign(ticket, { by: null, from: t, until: null });
      return;
    }
    if (ticket.step === "clear") {
      this.tickets = this.tickets.filter((other) => other !== ticket);
      return;
    }
    if (ticket.step === "eat") {
      this.pay(ticket, ticket.from - ticket.orderedAt);
      // Takeaway guests have already left with their order. No table to clear.
      if (this.input.plan.seats.some((seat) => seat.id === ticket.seat && seat.pickup)) {
        this.tickets = this.tickets.filter((other) => other !== ticket);
        return;
      }
    }
    advanceTicket(ticket, t, this.input.plan);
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
      const seat = guestSpot(plan, Number(guest.id.split("-").at(-1)), taken);
      const who = hosted ? free("host")[0]?.name : SELF;
      if (!who) break;
      if (!seat) continue;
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

export function advanceTicket(ticket: Ticket, t: number, plan?: RestaurantPlan): void {
  const order: readonly TicketStep[] = ["prep", "cook", "plate", "serve", "eat", "clear"];
  ticket.step = order[order.indexOf(ticket.step) + 1];
  ticket.by = null;
  ticket.from = t;
  const pickup = ticket.step === "eat" && plan?.seats.some((seat) => seat.id === ticket.seat && seat.pickup);
  ticket.until = ticket.step === "eat" ? t + (pickup ? SERVICE.pickupMs : SERVICE.ms.eat) : null;
}

export function stationsFor(plan: RestaurantPlan, step: CookStep): RestaurantPlan["stoves"] {
  if (step === "cook") return plan.stoves;
  return step === "prep" && plan.prep.length > 0 ? plan.prep : plan.pass;
}

export function stationFree(tickets: readonly Ticket[], step: CookStep, plan: RestaurantPlan): boolean {
  const stations = stationsFor(plan, step);
  const steps: readonly CookStep[] = plan.prep.length === 0 && step !== "cook" ? ["prep", "plate"] : [step];
  return tickets.filter((ticket) => ticket.by !== null && (steps as readonly TicketStep[]).includes(ticket.step)).length < stations.length;
}

export function ticketFor(tickets: readonly Ticket[], step: CookStep, plan: RestaurantPlan, preferred?: string | null): Ticket | null {
  const here = tickets.filter((ticket) => ticket.step === step && ticket.by !== YOU);
  const pinned = here.find(ticket => ticket.id === preferred);
  if (pinned && (pinned.by !== null || stationFree(tickets, step, plan))) return pinned;
  const open = here.find((ticket) => ticket.by === null);
  if (open && stationFree(tickets, step, plan)) return open;
  return here.find((ticket) => ticket.by !== null) ?? null;
}

export function cookSeed(seed: number, ticket: Pick<Ticket, "id" | "step" | "from">): number {
  return hashString(`cook:${seed}:${ticket.id}:${ticket.step}:${ticket.from}`);
}
