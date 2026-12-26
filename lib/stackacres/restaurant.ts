/**
 * The restaurant on the City plaza: what is saved for the player who owns it, and what the browser is sent.
 *
 * WHERE GOLD LEAVES: the price of the place, furniture, hiring fees and Market deliveries, each paid once.
 * WHERE GOLD ENTERS: the till, emptied at the desk, for takings less wages. Its size is held down by the fridge
 * (./restaurant-menu.ts), the guests who come in a day and the day the till holds (./restaurant-shift.ts).
 *
 * Staff are the Market's own people (lib/stackacres-td/store-cast.ts) with a role on top. Nobody works both.
 */

import { hashString } from "@/lib/seeded-random";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS, clockLabel } from "./clock";
import { applicantsFor } from "./grocery-crew";
import { STARTING_RESTAURANT_LAYOUT, missingToOpen, restaurantPlan, type RestaurantPlacement } from "./restaurant-layout";
import { STARTING_MENU, platesLeft, type Fridge, type RestaurantMenu, type Venue } from "./restaurant-menu";
import { hoursFor, freshShift, settleShift, shiftAt, type RestaurantHire, type Shift, type ShiftInput, type ShiftTill } from "./restaurant-shift";

/** What the restaurant costs, in Gold. Between the Lounge (40,000) and the Market (100,000). */
export const RESTAURANT_PRICE = 60_000;
export const BAKERY_PRICE = 40_000;
export const priceFor = (venue: Venue) => venue === "bakery" ? BAKERY_PRICE : RESTAURANT_PRICE;
export const RESTAURANT_MAX_STAFF = 6;

export interface RestaurantState {
  /** Decides who comes to eat and what they order. */
  seed: number;
  layout: RestaurantPlacement[];
  staff: RestaurantHire[];
  menu: RestaurantMenu;
  fridge: Fridge;
  shift: Shift;
  till: ShiftTill;
  /** Everything ever collected from the till, in Gold. */
  collected: number;
  version: number;
}

export interface RestaurantView {
  owned: boolean;
  price: number;
  /** A worker can use a supplied kitchen before purchasing it. */
  state: RestaurantState | null;
  /** Today's applicants, by name. */
  applicants: string[];
}

export function newRestaurant(profileId: string, farmNow: number, venue: Venue = "restaurant"): Omit<RestaurantState, "version"> {
  const bakery = venue === "bakery";
  const layout: RestaurantPlacement[] = STARTING_RESTAURANT_LAYOUT.map((item) => {
    if (bakery && item.kind === "table-wood") return { ...item, kind: "table-check" };
    if (bakery && item.kind === "rug-red") return { ...item, kind: "rug-gold" };
    return { ...item };
  });
  return {
    seed: hashString(`${venue}-seed:${profileId}`),
    layout,
    staff: [],
    menu: bakery ? { lunch: ["bread", "biscuits"], dinner: ["cake", "pot_pie", "bread"] } : { lunch: [...STARTING_MENU.lunch], dinner: [...STARTING_MENU.dinner] },
    fridge: {},
    shift: { ...freshShift(farmNow), venue },
    till: { takings: 0, wages: 0, openedAt: farmNow },
    collected: 0,
  };
}

export function shiftInput(state: Pick<RestaurantState, "seed" | "layout" | "staff" | "menu">): ShiftInput {
  return { seed: state.seed, plan: restaurantPlan(state.layout), staff: state.staff, menu: state.menu };
}

/** The restaurant as of `farmNow`. */
export function settleRestaurant<T extends Omit<RestaurantState, "version">>(state: T, farmNow: number): T {
  return { ...state, ...settleShift(state, shiftInput(state), farmNow) };
}

/** What emptying the till pays: takings less wages, whole Gold, never below nothing. */
export function restaurantTillPay(till: ShiftTill): number {
  return Math.max(0, Math.floor(till.takings - till.wages));
}

/**
 * Whether a shift is being worked right now, when the menu, the floor and the fridge are left alone. An open
 * hour with nothing on the menu to cook and nobody still in the room is not one, so running dry never locks
 * the owner out of their own fridge.
 */
export function inService(state: Pick<RestaurantState, "layout" | "menu" | "fridge" | "shift">, farmNow: number): boolean {
  if (state.shift.tickets.length + state.shift.waiting.length > 0) return true;
  const shift = shiftAt(farmNow, state.shift.venue);
  if (!shift || missingToOpen(restaurantPlan(state.layout)).length > 0) return false;
  return state.menu[shift].some((dish) => platesLeft(state.fridge, dish) > 0);
}

export interface RestaurantStatus {
  /** "Lunch", "Dinner", or what is happening between them. */
  title: string;
  /** What the owner should do about it, or nothing. */
  fix: string | null;
}

/** Where the day has got to, and the first thing standing in the way of feeding anybody. */
export function restaurantStatus(state: Pick<RestaurantState, "layout" | "menu" | "fridge" | "staff" | "shift">, farmNow: number): RestaurantStatus {
  const now = shiftAt(farmNow, state.shift.venue);
  const SHIFTS = hoursFor(state.shift.venue);
  const hour = (farmNow % STACKACRES_DAY_MS) / STACKACRES_HOUR_MS;
  const next = now ?? (hour >= SHIFTS.lunch.opens && hour < SHIFTS.dinner.opens ? "dinner" : "lunch");
  const { label, opens, closes } = SHIFTS[next];
  const title = now ? `${label}, until ${clockLabel(closes)}` : `${label} opens at ${clockLabel(opens)}`;
  const missing = missingToOpen(restaurantPlan(state.layout));
  if (missing.length > 0) return { title: "Closed", fix: `Put out ${missing.join(", ")} to open.` };
  if (state.menu[next].length === 0) return { title, fix: `There's nothing on the ${label.toLowerCase()} menu.` };
  if (!state.menu[next].some((dish) => platesLeft(state.fridge, dish) > 0)) return { title, fix: `The fridge can't make anything on the ${label.toLowerCase()} menu.` };
  if (!state.staff.some((hire) => hire.role === "cook")) return { title, fix: "There's no cook. Work the kitchen yourself or hire one." };
  return { title, fix: null };
}

export function restaurantView(state: RestaurantState | null, marketStaff: readonly string[], profileId: string, now: Date, offsetMs: number, venue: Venue = "restaurant"): RestaurantView {
  const settled = state && settleRestaurant(state, now.getTime() + offsetMs);
  const taken = [...marketStaff, ...(state?.staff.map((hire) => hire.name) ?? [])];
  return {
    owned: state !== null && !state.shift.employee,
    price: priceFor(venue),
    state: settled,
    applicants: applicantsFor(profileId, now.toISOString().slice(0, 10), taken).map((person) => person.name),
  };
}
