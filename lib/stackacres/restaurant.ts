/** The restaurant on the City plaza: what is saved for the player who owns it, and what the browser is sent. */

import { hashString } from "@/lib/seeded-random";
import { STORE_SHOPPERS } from "@/lib/stackacres-td/store-cast";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS, clockLabel } from "./clock";
import { applicantsFor } from "./grocery-crew";
import { STARTING_BAKERY_LAYOUT, STARTING_RESTAURANT_LAYOUT, missingToOpen, restaurantPlan, type RestaurantPlacement } from "./restaurant-layout";
import { BAKED_DISHES, STARTING_MENU, platesLeft, type Fridge, type RestaurantMenu, type Venue } from "./restaurant-menu";
import { MAX_PAID_ORDERS, hoursFor, freshShift, settleShift, shiftAt, type RestaurantHire, type Shift, type ShiftInput, type ShiftTill } from "./restaurant-shift";

export const RESTAURANT_PRICE = 60_000;
const BAKERY_PRICE = 40_000;
export const priceFor = (venue: Venue) => venue === "bakery" ? BAKERY_PRICE : RESTAURANT_PRICE;
export const RESTAURANT_MAX_STAFF = 6;

export interface RestaurantState {
  seed: number;
  layout: RestaurantPlacement[];
  staff: RestaurantHire[];
  menu: RestaurantMenu;
  fridge: Fridge;
  shift: Shift;
  till: ShiftTill;
  collected: number;
  version: number;
}

export interface RestaurantView {
  owned: boolean;
  price: number;
  state: RestaurantState | null;
  applicants: string[];
}

export function newRestaurant(profileId: string, farmNow: number, venue: Venue = "restaurant"): Omit<RestaurantState, "version"> {
  const bakery = venue === "bakery";
  const layout = (bakery ? STARTING_BAKERY_LAYOUT : STARTING_RESTAURANT_LAYOUT).map((item) => ({ ...item }));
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

// Alternate two house menus. Each shift teaches more than one cooking style.
const HOUSE_MENUS = [
  ["salad", "bread", "fish_fry", "stew", "cake", "venison_stew"],
  ["coleslaw", "biscuits", "fish_chowder", "pot_pie", "catfish_stew", "meat_pie"],
] as const;

/** A receipt can continue a job only on the farm day Marlowe hired the player. */
export function kitchenJobToday(shift: Shift, farmNow: number) {
  return shift.employee?.day === Math.floor(farmNow / STACKACRES_DAY_MS) ? shift.employee.job : undefined;
}

/** A preview consumes nothing. Only the server starts the ticket and chooses a seat. */
export function nextPaidOrder({ seed, shift }: Pick<RestaurantState, "seed" | "shift" | "menu">, farmNow: number) {
  const day = Math.floor(farmNow / STACKACRES_DAY_MS);
  const index = shift.employee?.day === day ? shift.employee.orders : 0;
  if (index >= MAX_PAID_ORDERS) return null;
  const dishes = shift.venue === "bakery" ? BAKED_DISHES : HOUSE_MENUS[Math.abs(day % 2)];
  return {
    day, index,
    id: `work-${day}-${index}`,
    dish: dishes[index % dishes.length],
    guest: STORE_SHOPPERS[(seed + index + (shift.venue === "bakery" ? 0 : Math.abs(day) * MAX_PAID_ORDERS)) % STORE_SHOPPERS.length],
  };
}

export function shiftInput(state: Pick<RestaurantState, "seed" | "layout" | "staff" | "menu" | "shift">): ShiftInput {
  return { seed: state.seed, plan: restaurantPlan(state.layout, state.shift.venue), staff: state.staff, menu: state.menu };
}

export function settleRestaurant<T extends Omit<RestaurantState, "version">>(state: T, farmNow: number): T {
  return { ...state, ...settleShift(state, shiftInput(state), farmNow) };
}

export function restaurantTillPay(till: ShiftTill): number {
  return Math.max(0, Math.floor(till.takings - till.wages));
}

/**
 * An open hour with nothing on the menu to cook and nobody still in the room is not one, so running dry never
 * locks the owner out of their own fridge.
 */
export function inService(state: Pick<RestaurantState, "layout" | "menu" | "fridge" | "shift">, farmNow: number): boolean {
  if (state.shift.tickets.length + state.shift.waiting.length > 0) return true;
  const shift = shiftAt(farmNow, state.shift.venue);
  if (!shift || missingToOpen(restaurantPlan(state.layout, state.shift.venue)).length > 0) return false;
  return state.menu[shift].some((dish) => platesLeft(state.fridge, dish) > 0);
}

export interface RestaurantStatus {
  title: string;
  fix: string | null;
  /** Which owner's screen sorts it out. */
  where?: "arrange" | "menu" | "fridge" | "hiring";
}

export function restaurantStatus(state: Pick<RestaurantState, "layout" | "menu" | "fridge" | "staff" | "shift">, farmNow: number): RestaurantStatus {
  const now = shiftAt(farmNow, state.shift.venue);
  const SHIFTS = hoursFor(state.shift.venue);
  const hour = (farmNow % STACKACRES_DAY_MS) / STACKACRES_HOUR_MS;
  const next = now ?? (hour >= SHIFTS.lunch.opens && hour < SHIFTS.dinner.opens ? "dinner" : "lunch");
  const { label, opens, closes } = SHIFTS[next];
  const title = now ? `${label}, until ${clockLabel(closes)}` : `${label} opens at ${clockLabel(opens)}`;
  const missing = missingToOpen(restaurantPlan(state.layout, state.shift.venue));
  if (missing.length > 0) return { title: "Closed", fix: `Put out ${missing.join(", ")} to open.`, where: "arrange" };
  if (state.menu[next].length === 0) return { title, fix: `There's nothing on the ${label.toLowerCase()} menu.`, where: "menu" };
  const ready = state.shift.display?.filter(({dish}) => state.menu[next].includes(dish)).length;
  if (ready) return { title: `${title} · ${ready} in case`, fix: null };
  if (!state.menu[next].some((dish) => platesLeft(state.fridge, dish) > 0)) return { title, fix: `The fridge can't make anything on the ${label.toLowerCase()} menu.`, where: "fridge" };
  if (!state.staff.some((hire) => hire.role === "cook")) return { title, fix: "There's no cook. Work the kitchen yourself or hire one.", where: "hiring" };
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
