import "server-only";

/**
 * The restaurant and the bakery: buying, staff, menu, stock, furniture, the display case, and cooking and
 * serving one paid order.
 */

import { createRestaurant, readRestaurant, restaurantRow, writeRestaurant } from "../stackacres-restaurant-store";
import { newGroceryState } from "@/lib/stackacres/grocery";
import {
  BAKED_DISHES,
  deliveryPrice,
  dishInputs,
  fridgeTotal,
  isDish,
  isIngredient,
  MENU_RULES,
  onMenu,
  type ShiftId,
  takeIngredients,
  type Venue,
} from "@/lib/stackacres/restaurant-menu";
import {
  inService,
  kitchenJobToday,
  newRestaurant,
  nextPaidOrder,
  priceFor,
  RESTAURANT_MAX_STAFF,
  type RestaurantState,
  restaurantTillPay,
  settleRestaurant,
  shiftInput,
} from "@/lib/stackacres/restaurant";
import { readStackAcresClockOffset } from "../stackacres-clock-store";
import { ensureProfile } from "../profile-store";
import {
  advanceTicket,
  carriedPlate,
  cookSeed,
  EMPLOYEE_PATIENCE,
  guestSpot,
  isStaffRole,
  orderWage,
  plateToPickUp,
  SERVICE,
  stationFree,
  YOU,
} from "@/lib/stackacres/restaurant-shift";
import { storePerson } from "@/lib/stackacres-td/store-cast";
import { readGrocery } from "../stackacres-grocery-store";
import { applicantsFor, hiringFee } from "@/lib/stackacres/grocery-crew";
import { isMachineItem } from "@/lib/stackacres/machine-items";
import {
  isRestaurantItemKind,
  RESTAURANT_ARRANGE_MESSAGES,
  RESTAURANT_ITEMS,
  restaurantLayoutProblem,
  type RestaurantPlacement,
  withPiece,
} from "@/lib/stackacres/restaurant-layout";
import { randomUUID } from "node:crypto";
import { BAKERY_LOCK_MS, bakeryOrder, bakeryResult, caseSize, type Recipe, recordBakeryRecipe, recordBakeryVisit } from "@/lib/stackacres/bakery";
import { recordDelivery } from "@/lib/stackacres/restaurant-chef";
import { COOK_MIN_MS, cookScore, MAX_PRESSES, PLATE, type CookStep } from "@/lib/stackacres/restaurant-cooking";
import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import {
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
  withRound,
  workersAt,
} from "./core";
import { firstName } from "./grocery";
import {
  finishPendingPayments,
  payForChange,
  payReceipt,
  stockedFromPack,
  shelfFill,
  tillPayout,
} from "./payments";
import type { StackAcresActionResult } from "./runner";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";

const SHIFT_IS_ON = "Wait till this shift is over.";

export async function groceryWithAvailableCrew(profileId: string, now: Date) {
  const kitchens = await Promise.all([readRestaurant(profileId), readRestaurant(profileId, "bakery")]);
  const employed = new Set(kitchens.flatMap(workersAt));
  const state = newGroceryState(now);
  return { ...state, staff: state.staff.filter((name) => !employed.has(name)) };
}

async function requireRestaurant(profileId: string, now: Date, venue: Venue, allowWorker = false): Promise<RestaurantState> {
  const state = await readRestaurant(profileId, venue);
  if (!state || (!allowWorker && state.shift.employee)) throw await refusal(profileId, now, `The ${venue} isn't yours yet.`, 404);
  return state;
}

async function changeRestaurant(
  profileId: string,
  now: Date,
  change: (state: RestaurantState, farmNow: number) => Partial<Omit<RestaurantState, "version">>,
  venue: Venue,
  allowWorker = false,
  write: typeof writeRestaurant = writeRestaurant,
): Promise<void> {
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const [state, offset] = await Promise.all([requireRestaurant(profileId, now, venue, allowWorker), readStackAcresClockOffset(profileId)]);
      const farmNow = now.getTime() + offset;
      const settled = settleRestaurant(state, farmNow);
      const { version, ...next } = { ...settled, ...change(settled, farmNow) };
      if (await write(profileId, version, next)) return;
    }
    throw new StackAcresRequestError("Something else changed in the restaurant. Try again.", 409);
  } catch (error) {
    throw await withRound(profileId, now, error);
  }
}

/** Marlowe offers work for this venue and farm day. Only accepting starts the first ticket. */
export async function workStackAcresKitchen(
  token: string, now = new Date(), venue: Venue = "restaurant", intent: "shop" | "job" | "accept" | "next" = "next",
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const at = now.getTime() + await readStackAcresClockOffset(profile.id);
  const old = await readRestaurant(profile.id, venue);
  if (old && !old.shift.employee) throw await refusal(profile.id, now, "You own this kitchen. Open your menu at the desk.");
  const state = old ? settleRestaurant(old, at) : newRestaurant(profile.id, at, venue);
  const employee = state.shift.employee;
  const today = Math.floor(at / STACKACRES_DAY_MS);
  const job = kitchenJobToday(state.shift, at);
  if (intent === "shop" || intent === "job") {
    if (job && (intent === "shop" || job !== "visitor")) return view(profile, now);
    state.shift.employee = {
      day: today, orders: employee?.day === today ? employee.orders : 0,
      job: intent === "job" ? "offered" : "visitor",
    };
    const saved = old ? await writeRestaurant(profile.id, old.version, state) : await createRestaurant(profile.id, state);
    if (!saved) throw await refusal(profile.id, now, "The kitchen changed. Ask Marlowe again.");
    return view(profile, now);
  }
  if (state.shift.tickets.some(t => venue === "bakery" || t.step !== "eat")) return view(profile, now);
  const next = nextPaidOrder(state, at);
  if (!next) throw await refusal(profile.id, now, "All paid orders are done. More come next farm day.");
  const { day, index: orders, id, guest, dish } = next;
  if (intent === "accept" ? job !== "offered" : job !== "hired") {
    throw await refusal(profile.id, now, "Talk to Marlowe about work here today first.");
  }
  // A paid shift is worked in the house's own room, which a worker never arranges.
  state.layout = newRestaurant(profile.id, at, venue).layout;
  const plan = shiftInput(state).plan;
  const occupied = new Set(state.shift.tickets.map(t => t.seat));
  const seat = venue === "bakery" ? guestSpot(plan, orders, occupied)
    : plan.seats.map((_, i) => plan.seats[(orders + i) % plan.seats.length]).find(s => !occupied.has(s.id));
  if (!seat) throw await refusal(profile.id, now, "Wait for a table to open up.");
  state.shift.employee = { day, orders: orders + 1, job: "hired" };
  state.shift.tickets = [{
    id, seat: seat.id, guest, dish, step: "prep", by: null, from: at, orderedAt: at, until: null, scores: {},
  }, ...state.shift.tickets];
  const saved = old && await writeRestaurant(profile.id, old.version, state);
  if (!saved) throw await refusal(profile.id, now, "Another shift just started. Try again.");
  return view(profile, now);
}

export async function buyStackAcresRestaurant(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const old = await readRestaurant(profile.id, venue);
  if (old && !old.shift.employee) throw await refusal(profile.id, now, `The ${venue} is already yours.`);
  if (old?.till.takings) throw await refusal(profile.id, now, "Collect your wages before buying.");
  const price = priceFor(venue);
  const offset = await readStackAcresClockOffset(profile.id);
  if (!old || !kitchenJobToday(old.shift, now.getTime() + offset)) {
    throw await refusal(profile.id, now, "Talk to Marlowe inside before buying.");
  }
  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_restaurant_buy",
    short: `The ${venue} costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      const next = newRestaurant(profile.id, now.getTime() + offset, venue);
      if (venue === "restaurant" && old.shift.chef) next.shift.chef = old.shift.chef;
      if (venue === "bakery") {
        if (old.shift.recipes) next.shift.recipes = old.shift.recipes;
        if (old.shift.regulars) next.shift.regulars = old.shift.regulars;
      }
      const created = await writeRestaurant(profile.id, old.version, next);
      if (!created) throw new StackAcresRequestError("The business changed. Try again.", 409);
    },
    landed: async () => {
      const mine = await readRestaurant(profile.id, venue);
      return mine !== null && !mine.shift.employee;
    },
  });
  return viewAfresh(token, now);
}

export async function hireStackAcresRestaurantWorker(token: string, input: { name: string; role: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const person = storePerson(input.name);
  const { role } = input;
  if (!person || !isStaffRole(role)) throw await refusal(profile.id, now, "Nobody by that name is looking for work.", 404);
  const name = firstName(person);
  const [state, market, other] = await Promise.all([
    requireRestaurant(profile.id, now, venue), readGrocery(profile.id), readRestaurant(profile.id, venue === "bakery" ? "restaurant" : "bakery"),
  ]);
  const atMarket = [...(market?.staff ?? []), ...workersAt(other)];
  if (atMarket.includes(person.name)) throw await refusal(profile.id, now, `${name} works at another business.`);
  const block = (staff: RestaurantState["staff"]): string | null =>
    staff.some((hire) => hire.name === person.name)
      ? `${name} already works here.`
      : staff.length >= RESTAURANT_MAX_STAFF
        ? `The ${venue} has room for ${RESTAURANT_MAX_STAFF} staff.`
        : null;
  const refused = block(state.staff);
  if (refused) throw await refusal(profile.id, now, refused);
  const taken = [...atMarket, ...state.staff.map((hire) => hire.name)];
  if (!applicantsFor(profile.id, stackacresExchangeDay(now), taken).some((p) => p.name === person.name)) {
    throw await refusal(profile.id, now, `${name} isn't looking for work today.`);
  }
  const gold = hiringFee(person);
  await payForChange(profile.id, now, {
    gold,
    reason: "stackacres_restaurant_hire",
    short: `Hiring ${name} costs ${gold.toLocaleString()} Gold.`,
    change: () => changeRestaurant(profile.id, now, (current) => {
      const full = block(current.staff);
      if (full) throw new StackAcresRequestError(full, 409);
      return { staff: [...current.staff, { name: person.name, role }] };
    }, venue),
    landed: async () => workersAt(await readRestaurant(profile.id, venue)).includes(person.name),
  });
  return viewAfresh(token, now);
}

/** Whatever this person had in hand goes back in the queue. */
function putDownWork(state: RestaurantState, name: string, farmNow: number): RestaurantState["shift"] {
  return {
    ...state.shift,
    tickets: state.shift.tickets.map((ticket) => (ticket.by === name && (name !== YOU || ticket.step !== "serve") ? { ...ticket, by: null, from: farmNow, until: null } : ticket)),
    waiting: state.shift.waiting.map((guest) => (guest.by === name ? { ...guest, by: null, seat: null, until: null } : guest)),
  };
}

export async function fireStackAcresRestaurantWorker(token: string, input: { name: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (!current.staff.some((hire) => hire.name === input.name)) throw new StackAcresRequestError("They don't work here.", 404);
    return { staff: current.staff.filter((hire) => hire.name !== input.name), shift: putDownWork(current, input.name, farmNow) };
  }, venue);
  return view(profile, now);
}

export async function assignStackAcresRestaurantWorker(token: string, input: { name: string; role: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const { role } = input;
  if (!isStaffRole(role)) throw await refusal(profile.id, now, "That isn't a job here.", 400);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (!current.staff.some((hire) => hire.name === input.name)) throw new StackAcresRequestError("They don't work here.", 404);
    return { staff: current.staff.map((hire) => (hire.name === input.name ? { ...hire, role } : hire)), shift: putDownWork(current, input.name, farmNow) };
  }, venue);
  return view(profile, now);
}

export async function setStackAcresRestaurantMenu(token: string, input: { shift: ShiftId; dishes: readonly string[] }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const dishes = [...new Set(input.dishes)].filter(isDish);
  if (venue === "bakery" && dishes.some((dish) => !BAKED_DISHES.includes(dish))) throw await refusal(profile.id, now, "Choose a baked recipe.", 400);
  if (dishes.length !== input.dishes.length || dishes.length > MENU_RULES.dishesPerMenu) {
    throw await refusal(profile.id, now, `A menu takes up to ${MENU_RULES.dishesPerMenu} dishes.`, 400);
  }
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
    return { menu: { ...current.menu, [input.shift]: dishes } };
  }, venue);
  return view(profile, now);
}

export async function stockStackAcresRestaurant(
  token: string,
  input: { item: string; quantity: number; from: "pack" | "market" },
  now = new Date(),
  venue: Venue = "restaurant",
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const { item, quantity } = input;
  if (!isMachineItem(item) || !isIngredient(item) || !Number.isInteger(quantity) || quantity <= 0) {
    throw await refusal(profile.id, now, "Nothing on the menu uses that.", 400);
  }
  if (venue === "bakery" && !BAKED_DISHES.some((dish) => dishInputs(dish).some((input) => input.item === item))) {
    throw await refusal(profile.id, now, "The bakery doesn't use that.", 400);
  }
  const { fill, saved } = shelfFill(item, quantity, async () => {
    const mine = await readRestaurant(profile.id, venue);
    return mine && { version: mine.version, shelf: mine.fridge };
  });
  // Open during service too: the first dish an empty kitchen can make would otherwise shut its owner out mid-shop.
  const putIn = (current: RestaurantState) => {
    if (fridgeTotal(current.fridge) + quantity > MENU_RULES.fridgeHolds) throw new StackAcresRequestError("The fridge can't hold that much.", 409);
    return { fridge: fill(current.version, current.fridge) };
  };
  await requireRestaurant(profile.id, now, venue);
  if (input.from === "market") {
    const each = deliveryPrice(item);
    if (each === null) throw await refusal(profile.id, now, "The Market doesn't carry that.", 400);
    const gold = each * quantity;
    await payForChange(profile.id, now, {
      gold,
      reason: "stackacres_restaurant_delivery",
      short: `That delivery costs ${gold.toLocaleString()} Gold.`,
      change: () => changeRestaurant(profile.id, now, putIn, venue),
      landed: saved,
    });
    return viewAfresh(token, now);
  }
  const write = stockedFromPack(now, {
    venue,
    goods: { item, quantity },
    short: "You do not have enough of that.",
    row: restaurantRow,
    write: writeRestaurant,
    saved,
  });
  await changeRestaurant(profile.id, now, putIn, venue, false, write);
  return view(profile, now);
}

function checkRestaurantFloor(layout: readonly RestaurantPlacement[], venue: Venue): void {
  const problem = restaurantLayoutProblem(layout, [], venue);
  if (problem) throw new StackAcresRequestError(RESTAURANT_ARRANGE_MESSAGES[problem], 409);
}

export async function buyStackAcresRestaurantItem(token: string, input: { kind: string; tx: number; ty: number }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const { kind } = input;
  if (!isRestaurantItemKind(kind)) throw await refusal(profile.id, now, "That isn't sold here.", 400);
  const { gold, label } = RESTAURANT_ITEMS[kind];
  const piece: RestaurantPlacement = { id: `${kind}-${randomUUID().slice(0, 8)}`, kind, tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) };
  await requireRestaurant(profile.id, now, venue);
  await payForChange(profile.id, now, {
    gold,
    reason: "stackacres_restaurant_item",
    short: `The ${label.toLowerCase()} costs ${gold.toLocaleString()} Gold.`,
    change: () => changeRestaurant(profile.id, now, (current, farmNow) => {
      if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
      const layout = withPiece(current.layout, piece);
      checkRestaurantFloor(layout, venue);
      return { layout };
    }, venue),
    landed: async () => (await readRestaurant(profile.id, venue))?.layout.some(({ id }) => id === piece.id) ?? false,
  });
  return viewAfresh(token, now);
}

/** With no square, the piece goes into storage. */
export async function placeStackAcresRestaurantItem(token: string, input: { id: string; to: { tx: number; ty: number } | null }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    if (inService(current, farmNow)) throw new StackAcresRequestError(SHIFT_IS_ON, 409);
    const piece = current.layout.find((item) => item.id === input.id);
    if (!piece) throw new StackAcresRequestError("That isn't in your restaurant.", 404);
    const layout = withPiece(current.layout, { ...piece, tx: input.to ? Math.trunc(input.to.tx) : null, ty: input.to ? Math.trunc(input.to.ty) : null });
    checkRestaurantFloor(layout, venue);
    return { layout };
  }, venue);
  return view(profile, now);
}

const presentUntil = (state: RestaurantState, farmNow: number) => ({ ...state.shift, presentUntil: farmNow + SERVICE.presentMs });

export async function stockStackAcresDisplay(token: string, { dish, mix }: Recipe, now = new Date()) {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current) => {
    const { recipes = [], display = [] } = current.shift;
    const recipe = recipes.find(r => r.dish === dish && r.mix === mix);
    if (!recipe) throw new StackAcresRequestError("Finish that recipe first.", 409);
    if (!onMenu(current.menu, dish)) throw new StackAcresRequestError("Add that dish to a menu before stocking it.", 409);
    if (display.length >= caseSize(recipes.length)) throw new StackAcresRequestError("The display case is full.", 409);
    const fridge = takeIngredients(current.fridge, recipe.dish);
    if (!fridge) throw new StackAcresRequestError("Stock the fridge for this recipe first.", 409);
    return { fridge, shift: { ...current.shift, display: [...display, recipe] } };
  }, "bakery");
  return view(profile, now);
}

export async function attendStackAcresRestaurant(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => ({ shift: presentUntil(current, farmNow) }), venue, true);
  return view(profile, now);
}

export async function startStackAcresCooking(token: string, input: { ticket: string; step?: CookStep }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const { tickets } = current.shift;
    const ticket = tickets.find((other) => other.id === input.ticket);
    if (!ticket || (input.step !== undefined && ticket.step !== input.step) ||
      (ticket.step !== "prep" && ticket.step !== "cook" && ticket.step !== "plate")) {
      throw new StackAcresRequestError("That plate has moved on.", 409);
    }
    if (tickets.some((other) => other.by === YOU)) throw new StackAcresRequestError("Finish the order you have in hand first.", 409);
    if (ticket.by === null && !stationFree(tickets, ticket.step, shiftInput(current).plan)) throw new StackAcresRequestError("Somebody's using that.", 409);
    const mine = { ...ticket, by: YOU, from: farmNow, until: farmNow + (venue === "bakery" ? BAKERY_LOCK_MS : SERVICE.lockMs) };
    return { shift: { ...presentUntil(current, farmNow), tickets: tickets.map((other) => (other === ticket ? mine : other)) } };
  }, venue, true);
  return view(profile, now);
}

/** Hands a cooking game in. The browser sends what was pressed; the score is worked out here. */
export async function finishStackAcresCooking(token: string, input: { ticket: string; presses: readonly number[]; round?: number }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  let score = 0;
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const ticket = current.shift.tickets.find((other) => other.id === input.ticket);
    if (!ticket || ticket.by !== YOU || (ticket.step !== "prep" && ticket.step !== "cook" && ticket.step !== "plate")) {
      throw new StackAcresRequestError("The kitchen took that one back.", 409);
    }
    // Older clients only sent the ticket ID. Current rounds also identify the
    // station claim, so a late retry cannot complete someone’s newer round.
    const seed = cookSeed(current.seed, ticket);
    if (input.round !== undefined && input.round !== seed) throw new StackAcresRequestError("That cooking round has ended.", 409);
    const { step } = ticket;
    const finishMs = step === "plate" && venue === "restaurant" ? input.presses[PLATE.parts] : undefined;
    const minimum = finishMs === undefined ? COOK_MIN_MS[step] : Math.max(COOK_MIN_MS[step], PLATE.showMs + finishMs);
    if (farmNow - ticket.from < minimum) throw new StackAcresRequestError("That was too quick.", 409);
    if (current.shift.employee && !input.presses.length) {
      return { shift: putDownWork(current, YOU, farmNow) };
    }
    const done = { ...ticket, scores: { ...ticket.scores } };
    if (venue === "bakery") {
      const result = bakeryResult(bakeryOrder(current.seed, ticket, current.shift.recipes?.length), step, input.presses, farmNow - ticket.from);
      if (!result) throw new StackAcresRequestError("That bake is incomplete. Try the station again.", 400);
      score = result.score;
      done.bake = { ...ticket.bake, ...result.bake };
    } else {
      score = cookScore(step, seed, input.presses.slice(0, MAX_PRESSES), ticket.dish, true);
    }
    done.scores[step] = score;
    const shift = presentUntil(current, farmNow);
    if (venue === "bakery" && step === "plate" && done.bake?.mix !== undefined && done.bake.pull !== undefined) {
      const mix = done.bake.mix;
      const recipes = shift.recipes ?? [];
      shift.recipes = recordBakeryRecipe(recipes, done.dish, mix, done.scores, done.bake);
    }
    advanceTicket(done, farmNow);
    return { shift: { ...shift, tickets: current.shift.tickets.map((other) => (other === ticket ? done : other)) } };
  }, venue, true);
  return { ...(await view(profile, now)), cooked: { score } };
}

export async function pickUpStackAcresRestaurantPlate(token: string, input: { ticket: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const { tickets } = current.shift;
    if (tickets.some((ticket) => ticket.by === YOU)) throw new StackAcresRequestError("Finish the order you have in hand first.", 409);
    const ticket = plateToPickUp(tickets);
    if (ticket?.id !== input.ticket) throw new StackAcresRequestError("That plate has moved on.", 409);
    const plate = { ...ticket, by: YOU, from: farmNow, until: Math.min(farmNow + SERVICE.carryMs, ticket.orderedAt + (current.shift.employee ? EMPLOYEE_PATIENCE : SERVICE.foodPatience)) };
    return { shift: { ...presentUntil(current, farmNow), tickets: tickets.map((other) => (other === ticket ? plate : other)) } };
  }, venue, true);
  return view(profile, now);
}

export async function serveStackAcresRestaurantPlate(token: string, input: { ticket: string; seat: string }, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const { tickets } = current.shift;
    const ticket = carriedPlate(tickets);
    if (ticket?.id !== input.ticket) throw new StackAcresRequestError("You aren't carrying that plate.", 409);
    if (ticket.seat !== input.seat) throw new StackAcresRequestError("Take this plate to the marked guest.", 409);
    const served = { ...ticket };
    advanceTicket(served, farmNow, shiftInput(current).plan);
    const shift = { ...presentUntil(current, farmNow), tickets: tickets.map((other) => (other === ticket ? served : other)) };
    if (venue === "bakery") shift.regulars = recordBakeryVisit(shift.regulars, served);
    else shift.chef = recordDelivery(shift.chef, served, farmNow);
    if (!shift.employee) return { shift };
    return { shift: { ...shift, served: shift.served + 1 }, till: { ...current.till, takings: current.till.takings + orderWage(served) } };
  }, venue, true);
  return view(profile, now);
}

export async function dropStackAcresCooking(
  token: string, now = new Date(), venue: Venue = "restaurant", input: { ticket?: string; round?: number } = {},
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    const active = current.shift.tickets.find(t => t.by === YOU && t.step !== "serve");
    if ((input.ticket !== undefined && active?.id !== input.ticket) ||
      (input.round !== undefined && (!active || cookSeed(current.seed, active) !== input.round))) {
      throw new StackAcresRequestError("That cooking round has ended.", 409);
    }
    return { shift: putDownWork(current, YOU, farmNow) };
  }, venue, true);
  return view(profile, now);
}

/** The till is emptied under its version guard with the receipt alongside, so it is paid at most once. */
export async function collectStackAcresRestaurantTill(token: string, now = new Date(), venue: Venue = "restaurant"): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  let pay = 0;
  const till = tillPayout<RestaurantState>(now, "stackacres_restaurant_till", "restaurant", () => pay);
  await changeRestaurant(profile.id, now, (current, farmNow) => {
    pay = restaurantTillPay(current.till);
    const full = farmNow >= current.till.openedAt + SERVICE.tillDays * STACKACRES_DAY_MS;
    if (pay <= 0 && !full) throw new StackAcresRequestError("Nothing in the till yet.", 409);
    const shift = { ...current.shift, served: 0, lost: 0, hungry: { food: 0, slow: 0 } };
    if (venue === "bakery" && !shift.employee) shift.caseSales = { count: 0, takings: 0 };
    return { till: { takings: 0, wages: 0, openedAt: farmNow }, collected: current.collected + pay, shift };
  }, venue, true, till.write);
  await payReceipt(till.receipt(), profile.id);
  return { ...(await viewAfresh(token, now)), restaurantPaid: pay };
}
