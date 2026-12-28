import "server-only";

/**
 * The Market in the city (stored as `grocery`): taking it over, its loan, crew, orders, stock, till and layout.
 */

import { groceryFreeTakeOverEnabled, type GroceryState, noPostFor } from "@/lib/stackacres/grocery";
import { createGrocery, readGrocery, writeGrocery } from "../stackacres-grocery-store";
import { freshTill, groceryRates, groceryStockBin, readTill, settleTill } from "@/lib/stackacres/grocery-economy";
import {
  ARRANGE_MESSAGES,
  GROCERY_ITEMS,
  type GroceryPlacement,
  isGroceryItemKind,
  layoutCapacity,
  layoutProblem,
  withItem,
} from "@/lib/stackacres/grocery-layout";
import { type OrderIntent, procure, settleGrocery } from "@/lib/stackacres/grocery-orders";
import { readStackAcresClockOffset } from "../stackacres-clock-store";
import { storePerson, type StorePerson } from "@/lib/stackacres-td/store-cast";
import { ensureProfile } from "../profile-store";
import { isLoanDown, loanTerms, MARKET_PRICE, payoff, splitTill } from "@/lib/stackacres/market-deal";
import { randomUUID } from "node:crypto";
import { readRestaurant } from "../stackacres-restaurant-store";
import { applicantsFor, hiringFee } from "@/lib/stackacres/grocery-crew";
import { isMachineItem } from "@/lib/stackacres/machine-items";
import { adjustStackAcresInventory } from "../stackacres-store";
import {
  farmGrowDay,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
  withRound,
  workersAt,
} from "./core";
import {
  finishPendingPayments,
  payForChange,
  payReceipt,
  refundGoldLedgered,
  returnItems,
  shelfFill,
  tillPayout,
  undoUnlessSaved,
} from "./payments";
import { groceryWithAvailableCrew } from "./restaurant";
import type { StackAcresActionResult } from "./runner";

async function requireGrocery(profileId: string, now: Date): Promise<GroceryState> {
  const state = await readGrocery(profileId);
  if (!state) throw await refusal(profileId, now, "The store isn't yours yet.", 404);
  return state;
}

const groceryRatesOf = (state: Pick<GroceryState, "staff" | "layout">) => groceryRates(state.staff, layoutCapacity(state.layout));

/**
 * Reads, changes and writes the store under a version guard, a few times. The till is settled first, so what it
 * earned at the old rate is banked.
 */
async function changeGrocery(
  profileId: string,
  now: Date,
  change: (state: GroceryState) => Partial<Omit<GroceryState, "version">>,
  write: typeof writeGrocery = writeGrocery,
): Promise<GroceryState> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const state = await requireGrocery(profileId, now);
    const effective = settleGrocery(state, profileId, now, state.supply ? await readStackAcresClockOffset(profileId) : 0);
    const changed = change(effective);
    const next = {
      staff: changed.staff ?? effective.staff,
      layout: changed.layout ?? effective.layout,
      stock: changed.stock ?? effective.stock,
      supply: changed.supply ?? effective.supply,
      till: changed.till ?? effective.till,
      collected: changed.collected ?? state.collected,
      loanOwed: changed.loanOwed ?? effective.loanOwed,
    };
    if (await write(profileId, state.version, next)) return { ...next, version: state.version + 1 };
  }
  throw await refusal(profileId, now, "Something else changed in the store. Try again.");
}

/** `changeGrocery`, with a round snapshot on any refusal `change` throws. */
async function changeGroceryChecked(
  profileId: string,
  now: Date,
  change: (state: GroceryState) => Partial<Omit<GroceryState, "version">>,
  write: typeof writeGrocery = writeGrocery,
): Promise<GroceryState> {
  try {
    return await changeGrocery(profileId, now, change, write);
  } catch (error) {
    throw await withRound(profileId, now, error);
  }
}

export const firstName = (person: StorePerson) => person.label.split(",")[0];

/** Development only, and free. */
export async function takeOverStackAcresGrocery(token: string, now = new Date()): Promise<StackAcresView> {
  if (!groceryFreeTakeOverEnabled()) throw new StackAcresRequestError("The Market has to be bought from its owner.", 404);
  const profile = await ensureProfile(token);
  await createGrocery(profile.id, await groceryWithAvailableCrew(profile.id, now));
  return view(profile, now);
}

/** A loan with nothing down moves no Gold now. */
export async function buyStackAcresMarket(
  token: string,
  input: { payment: "cash" } | { payment: "loan"; down: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if ((await readGrocery(profile.id)) !== null) throw await refusal(profile.id, now, "The Market is already yours.");

  let owed = 0;
  let due = MARKET_PRICE;
  if (input.payment === "loan") {
    if (!isLoanDown(input.down)) throw await refusal(profile.id, now, "That isn't a down payment the owner will lend on.", 400);
    const terms = loanTerms(input.down);
    owed = terms.owed;
    due = terms.down;
  }

  const open = async () => {
    const created = await createGrocery(profile.id, { ...await groceryWithAvailableCrew(profile.id, now), loanOwed: owed });
    if (!created) throw new StackAcresRequestError("The Market is already yours.", 409);
  };
  if (due > 0) {
    await payForChange(profile.id, now, {
      gold: due,
      reason: "stackacres_market_buy",
      short: `That takes ${due.toLocaleString()} Gold now.`,
      change: open,
      landed: async () => (await readGrocery(profile.id)) !== null,
    });
  } else {
    await open().catch(async (error: unknown) => { throw await withRound(profile.id, now, error); });
  }
  return viewAfresh(token, now);
}

export async function payStackAcresMarketLoan(token: string, input: { amount: number }, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const state = await requireGrocery(profile.id, now);
  const asked = payoff(state.loanOwed, input.amount);
  if (asked <= 0) {
    throw await refusal(profile.id, now, state.loanOwed <= 0 ? "Nothing is owed on the Market." : "Say how much to pay.");
  }
  let applied = 0;
  let left = 0;
  await payForChange(profile.id, now, {
    gold: asked,
    reason: "stackacres_market_loan",
    short: `That takes ${asked.toLocaleString()} Gold.`,
    change: () => changeGroceryChecked(profile.id, now, (current) => {
      applied = payoff(current.loanOwed, asked);
      left = current.loanOwed - applied;
      return { loanOwed: left };
    }),
    landed: async () => {
      const market = await readGrocery(profile.id);
      return applied > 0 && market !== null && market.loanOwed <= left;
    },
  });
  // The till may have paid some of it off while this was in flight: only what was needed is kept.
  if (applied < asked) await refundGoldLedgered(profile.id, asked - applied, `stackacres_market_loan_spare:${profile.id}:${randomUUID()}`);
  return viewAfresh(token, now);
}

export async function hireStackAcresGroceryWorker(token: string, input: { name: string }, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const person = storePerson(input.name);
  if (!person) throw new StackAcresRequestError("Nobody by that name is looking for work.", 404);
  const name = firstName(person);
  const state = await requireGrocery(profile.id, now);
  if (state.staff.includes(person.name)) throw await refusal(profile.id, now, `${name} already works here.`);
  const kitchens = await Promise.all([readRestaurant(profile.id), readRestaurant(profile.id, "bakery")]);
  const elsewhere = kitchens.flatMap(workersAt);
  if (elsewhere.includes(person.name)) throw await refusal(profile.id, now, `${name} works in another kitchen.`);
  if (!applicantsFor(profile.id, now.toISOString().slice(0, 10), [...state.staff, ...elsewhere]).some((p) => p.name === person.name)) {
    throw await refusal(profile.id, now, `${name} isn't looking for work today.`);
  }
  const noPost = noPostFor(person, state);
  if (noPost) throw await refusal(profile.id, now, noPost);

  const fee = hiringFee(person);
  await payForChange(profile.id, now, {
    gold: fee,
    reason: "stackacres_grocery_hire",
    short: `Hiring ${name} costs ${fee.toLocaleString()} Gold.`,
    change: () => changeGroceryChecked(profile.id, now, (current) => {
      if (current.staff.includes(person.name)) throw new StackAcresRequestError(`${name} already works here.`, 409);
      const full = noPostFor(person, current);
      if (full) throw new StackAcresRequestError(full, 409);
      return { staff: [...current.staff, person.name] };
    }),
    landed: async () => (await readGrocery(profile.id))?.staff.includes(person.name) ?? false,
  });
  return viewAfresh(token, now);
}

export async function fireStackAcresGroceryWorker(token: string, input: { name: string }, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeGroceryChecked(profile.id, now, (current) => {
    if (!current.staff.includes(input.name)) throw new StackAcresRequestError("They don't work here.", 404);
    return { staff: current.staff.filter((name) => name !== input.name) };
  });
  return view(profile, now);
}

/**
 * The till is emptied under its version guard with the receipt alongside, so it is paid at most once. A full till
 * whose wages ate everything still empties, so the shop opens again.
 */
export async function collectStackAcresGroceryTill(token: string, now = new Date()): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  let pay = 0;
  let toLoan = 0;
  const till = tillPayout<GroceryState>(now, "stackacres_grocery_till", "grocery", () => pay);
  await changeGroceryChecked(profile.id, now, (current) => {
    const settled = settleTill(current.till, current.stock, groceryRatesOf(current), now);
    const reading = readTill(settled.till, groceryRatesOf(current), now);
    if (reading.pay <= 0 && !reading.full) throw new StackAcresRequestError("Nothing in the till yet.", 409);
    // A share goes to the loan out of the takings only; the wallet is never touched here.
    const split = splitTill(reading.pay, current.loanOwed);
    pay = split.toPlayer;
    toLoan = split.toLoan;
    return {
      till: freshTill(now),
      stock: settled.stock,
      collected: current.collected + reading.pay,
      loanOwed: current.loanOwed - split.toLoan,
    };
  }, till.write);
  await payReceipt(till.receipt(), profile.id);
  return { ...(await viewAfresh(token, now)), groceryPaid: pay, groceryToLoan: toLoan };
}

export async function orderStackAcresGrocery(token: string, input: OrderIntent, now = new Date()) {
  const profile = await ensureProfile(token);
  const day = await farmGrowDay(profile.id, now);
  await changeGroceryChecked(profile.id, now, state => {
    if (input.version !== state.version || input.day !== day) {
      throw new StackAcresRequestError("The offer changed. Check today’s prices.", 409);
    }
    if (input.mode === "stop") {
      if (!state.supply) throw new StackAcresRequestError("No standing orders.", 409);
      return { supply: { ...state.supply, automatic: state.supply.automatic.filter(rule => rule.crop !== input.crop) } };
    }
    if (groceryRatesOf(state).stockCapacityPerHour.produce <= 0) {
      throw new StackAcresRequestError("Staff a produce island before ordering.", 409);
    }
    const result = procure(state, profile.id, day, input, input.mode === "auto");
    if (typeof result === "string") throw new StackAcresRequestError(result, 409);
    return result;
  });
  return view(profile, now);
}

export async function depositStackAcresGroceryStock(
  token: string,
  input: { item: string; quantity: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if (!isMachineItem(input.item) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw await refusal(profile.id, now, "Choose a real farm good and a positive quantity.", 400);
  }
  if (!groceryStockBin(input.item)) {
    throw await refusal(profile.id, now, "That good does not belong in a grocery stock bin.", 400);
  }
  const item = input.item;
  await requireGrocery(profile.id, now);
  if ((await adjustStackAcresInventory(profile.id, item, -input.quantity)) === null) {
    throw await refusal(profile.id, now, "You do not have enough of that good.", 400);
  }
  const { fill, saved } = shelfFill(item, input.quantity, async () => {
    const market = await readGrocery(profile.id);
    return market && { version: market.version, shelf: market.stock };
  });
  try {
    await changeGroceryChecked(profile.id, now, (state) => ({ stock: fill(state.version, state.stock) }));
  } catch (error) {
    await undoUnlessSaved(error, saved, () => returnItems(profile.id, [{ item, quantity: input.quantity }]));
  }
  return viewAfresh(token, now);
}

function arrangeRefusal(layout: readonly GroceryPlacement[]): StackAcresRequestError | null {
  const problem = layoutProblem(layout);
  return problem ? new StackAcresRequestError(ARRANGE_MESSAGES[problem], 409) : null;
}

export async function buyStackAcresGroceryItem(
  token: string,
  input: { kind: string; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  if (!isGroceryItemKind(input.kind)) throw new StackAcresRequestError("That isn't sold here.", 400);
  const kind = input.kind;
  const def = GROCERY_ITEMS[kind];
  const profile = await ensureProfile(token);
  const item: GroceryPlacement = { id: `${kind}-${randomUUID().slice(0, 8)}`, kind, tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) };
  const state = await requireGrocery(profile.id, now);
  const refused = arrangeRefusal(withItem(state.layout, item));
  if (refused) throw await refusal(profile.id, now, refused.message, refused.status);

  await payForChange(profile.id, now, {
    gold: def.gold,
    reason: "stackacres_grocery_item",
    short: `A ${def.label.toLowerCase()} costs ${def.gold.toLocaleString()} Gold.`,
    change: () => changeGroceryChecked(profile.id, now, (current) => {
      const layout = withItem(current.layout, item);
      const refused = arrangeRefusal(layout);
      if (refused) throw refused;
      return { layout };
    }),
    landed: async () => (await readGrocery(profile.id))?.layout.some(({ id }) => id === item.id) ?? false,
  });
  return viewAfresh(token, now);
}

export async function placeStackAcresGroceryItem(
  token: string,
  input: { id: string; tx: number; ty: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeGroceryChecked(profile.id, now, (current) => {
    const item = current.layout.find((i) => i.id === input.id);
    if (!item) throw new StackAcresRequestError("That isn't in your store.", 404);
    const layout = withItem(current.layout, { ...item, tx: Math.trunc(input.tx), ty: Math.trunc(input.ty) });
    const refused = arrangeRefusal(layout);
    if (refused) throw refused;
    return { layout };
  });
  return view(profile, now);
}

export async function storeStackAcresGroceryItem(token: string, input: { id: string }, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await changeGroceryChecked(profile.id, now, (current) => {
    const item = current.layout.find((i) => i.id === input.id);
    if (!item) throw new StackAcresRequestError("That isn't in your store.", 404);
    const layout = withItem(current.layout, { ...item, tx: null, ty: null });
    const refused = arrangeRefusal(layout);
    if (refused) throw refused;
    return { layout };
  });
  return view(profile, now);
}
