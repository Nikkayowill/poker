import "server-only";

/**
 * The Lantern Lounge: snacks for energy, and owning, stocking and emptying its till.
 */

import {
  freshLoungeTill,
  isLoungeMeal,
  isLoungeSnack,
  LOUNGE_FULL_OF_ENERGY,
  loungeLastOrders,
  LOUNGE_PRICE,
  LOUNGE_SNACKS,
  LOUNGE_SNACKS_A_DAY,
  loungeSnackEnergy,
  type LoungeState,
  newLoungeState,
  readLoungeTill,
  settleLounge,
} from "@/lib/stackacres/lounge";
import { ensureProfile, goldMovesSince } from "../profile-store";
import { ENERGY_MAX, energyAt } from "@/lib/stackacres/energy";
import { adjustStackAcresSecretLedger, readStackAcresEnergy } from "../stackacres-store";
import { createLounge, loungeRow, readLounge, writeLounge } from "../stackacres-lounge-store";
import {
  lost,
  moveStackAcresEnergy,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  viewAfresh,
  withRound,
} from "./core";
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

const LOUNGE_SNACK_SPEND = "stackacres_lounge_refreshment";

/** The energy lands on the spot and nothing goes in the pack, so a snack can never be sold back. */
export async function buyStackAcresLoungeRefreshment(
  token: string,
  itemInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isLoungeSnack(itemInput)) throw new StackAcresRequestError("The barkeep doesn't serve that.", 400);
  const item = itemInput;
  const { price } = LOUNGE_SNACKS[item];
  const profile = await ensureProfile(token);
  const before = energyAt(await readStackAcresEnergy(profile.id), now);
  if (before >= ENERGY_MAX) {
    throw await refusal(profile.id, now, LOUNGE_FULL_OF_ENERGY);
  }
  const bought = await goldMovesSince(profile.id, LOUNGE_SNACK_SPEND, `${stackacresExchangeDay(now)}T00:00:00.000Z`);
  if (bought.length >= LOUNGE_SNACKS_A_DAY) throw await refusal(profile.id, now, loungeLastOrders(now));
  // The count above is read, then spent against: two orders at once both read one under the cap. A place at the
  // bar is claimed in one step first, and given back if the snack is not served.
  const place = `lounge_snack:${stackacresExchangeDay(now)}`;
  const giveBack = () => adjustStackAcresSecretLedger(profile.id, place, -1).catch(lost("lounge snack place"));
  const taken = await adjustStackAcresSecretLedger(profile.id, place, 1);
  if (taken !== null && taken > LOUNGE_SNACKS_A_DAY) {
    await giveBack();
    throw await refusal(profile.id, now, loungeLastOrders(now));
  }
  try {
    await payForChange(profile.id, now, {
      gold: price,
      reason: LOUNGE_SNACK_SPEND,
      short: `You need ${price.toLocaleString()} Gold.`,
      change: () => moveStackAcresEnergy(profile.id, loungeSnackEnergy(item), now),
      landed: async () => energyAt(await readStackAcresEnergy(profile.id), now) > before,
    });
  } catch (error) {
    await giveBack();
    throw error;
  }
  return viewAfresh(token, now);
}

async function requireLounge(profileId: string, now: Date): Promise<LoungeState> {
  const state = await readLounge(profileId);
  if (!state) throw await refusal(profileId, now, "The Lounge isn't yours yet.", 404);
  return state;
}

/** Reads, changes and writes under a version guard, a few times. What the kitchen served since is banked first. */
async function changeLounge(
  profileId: string,
  now: Date,
  change: (state: LoungeState) => Partial<Omit<LoungeState, "version">>,
  write: typeof writeLounge = writeLounge,
): Promise<LoungeState> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const state = await requireLounge(profileId, now);
    const settled = settleLounge(state, now);
    const effective = { ...state, stock: settled.stock, till: settled.till };
    let changed: Partial<Omit<LoungeState, "version">>;
    try {
      changed = change(effective);
    } catch (error) {
      throw await withRound(profileId, now, error);
    }
    const next = {
      stock: changed.stock ?? effective.stock,
      till: changed.till ?? effective.till,
      collected: changed.collected ?? state.collected,
    };
    if (await write(profileId, state.version, next)) return { ...next, version: state.version + 1 };
  }
  throw await refusal(profileId, now, "Something else changed in the Lounge. Try again.");
}

export async function buyStackAcresLounge(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if ((await readLounge(profile.id)) !== null) throw await refusal(profile.id, now, "The Lounge is already yours.");

  await payForChange(profile.id, now, {
    gold: LOUNGE_PRICE,
    reason: "stackacres_lounge_buy",
    short: `The Lounge costs ${LOUNGE_PRICE.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await createLounge(profile.id, newLoungeState(now)))) {
        throw new StackAcresRequestError("The Lounge is already yours.", 409);
      }
    },
    landed: async () => (await readLounge(profile.id)) !== null,
  });
  return viewAfresh(token, now);
}

export async function stockStackAcresLounge(
  token: string,
  input: { item: string; quantity: number },
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  if (!isLoungeMeal(input.item) || !Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw await refusal(profile.id, now, "Choose a meal the kitchen serves and a positive amount.", 400);
  }
  const item = input.item;
  await requireLounge(profile.id, now);
  const { fill, saved } = shelfFill(item, input.quantity, async () => {
    const lounge = await readLounge(profile.id);
    return lounge && { version: lounge.version, shelf: lounge.stock };
  });
  const write = stockedFromPack(now, {
    venue: "lounge",
    goods: { item, quantity: input.quantity },
    short: "You do not have enough of that.",
    row: loungeRow,
    write: writeLounge,
    saved,
  });
  await changeLounge(profile.id, now, (state) => ({ stock: fill(state.version, state.stock) }), write);
  return viewAfresh(token, now);
}

/** The till is emptied under its version guard with the receipt written alongside, so it is paid at most once. */
export async function collectStackAcresLoungeTill(token: string, now = new Date()): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  let pay = 0;
  const till = tillPayout<LoungeState>(now, "stackacres_lounge_till", "lounge", () => pay);
  await changeLounge(profile.id, now, (current) => {
    const reading = readLoungeTill(current.till, now);
    if (reading.pay <= 0) throw new StackAcresRequestError("Nothing in the till yet.", 409);
    pay = reading.pay;
    return { till: freshLoungeTill(now), collected: current.collected + reading.pay };
  }, till.write);
  await payReceipt(till.receipt(), profile.id);
  return { ...(await viewAfresh(token, now)), loungePaid: pay };
}
