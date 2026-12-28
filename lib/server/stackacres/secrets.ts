import "server-only";

/**
 * Hidden spots in the yard and the Lucky Poker Dice they can turn up. Only the tap that finds one has a control
 * in the game today; donating, using and trading have none.
 */

import {
  HIDDEN_ZONES,
  type HiddenZoneId,
  isHiddenZoneId,
  isSecretItemId,
  nextUpkeepPaidAfterDiceTrade,
  rollSecretDiscovery,
  SECRET_ITEM_CATALOGUE,
  type SecretItemId,
  secretZoneAttemptKey,
  STACKACRES_DICE_BOOST_ARMED_KEY,
} from "@/lib/stackacres/secrets";
import { ensureProfile } from "../profile-store";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import {
  adjustStackAcresSecretLedger,
  markStackAcresDonated,
  raiseStackAcresUpkeep,
  readStackAcresCapacity,
  readStackAcresCropFieldsUnlocked,
  readStackAcresMuseum,
  readStackAcresSecretLedgerQty,
  readStackAcresUpkeep,
} from "../stackacres-store";
import { secureRandom } from "@/lib/secure-random";
import { listStackAcresAcres } from "../stackacres-acre-store";
import { upkeepState } from "@/lib/stackacres/upkeep";
import { unlockedPlotCount } from "@/lib/stackacres/sectors";
import { boughtAcreCount } from "@/lib/stackacres/acres";
import { readLand, recordStoryEvents, refusal, StackAcresRequestError, type StackAcresView, view } from "./core";
import { undoUnlessSaved } from "./payments";

/** The attempt is marked before the roll, so a crash can waste a tap but never give a second roll today. */
export async function tapStackAcresSecretZone(
  token: string,
  zoneIdInput: string,
  now = new Date(),
): Promise<StackAcresView & { discovery: SecretItemId | null }> {
  if (!isHiddenZoneId(zoneIdInput)) {
    throw new StackAcresRequestError("There is nothing to find there.", 400);
  }
  const zoneId: HiddenZoneId = zoneIdInput;
  const zone = HIDDEN_ZONES.find((candidate) => candidate.id === zoneId);
  if (!zone) throw new StackAcresRequestError("There is nothing to find there.", 400);
  const profile = await ensureProfile(token);

  const day = stackacresExchangeDay(now);
  const attemptKey = secretZoneAttemptKey(zoneId, day);

  const already = await readStackAcresSecretLedgerQty(profile.id, attemptKey);
  if (already >= 1) {
    return { ...(await view(profile, now)), discovery: null };
  }

  const marked = await adjustStackAcresSecretLedger(profile.id, attemptKey, 1);
  if (marked !== 1) {
    // Another tap marked it first (the count is past 1), so this one does not roll.
    return { ...(await view(profile, now)), discovery: null };
  }

  await recordStoryEvents(profile.id, [{ kind: "secret-zone-tapped", zoneId }], now);

  const found = rollSecretDiscovery(zone, secureRandom);
  let discovery: SecretItemId | null = null;
  if (found) {
    const credited = await adjustStackAcresSecretLedger(profile.id, found, 1);
    if (credited !== null) {
      discovery = found;
    } else {
      console.error("stackacres.secret_discovery_credit_failed", {
        profileId: profile.id,
        zoneId,
        item: found,
      });
    }
  }

  return { ...(await view(profile, now)), discovery };
}

export async function donateStackAcresSecretItem(
  token: string,
  itemIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isSecretItemId(itemIdInput)) throw new StackAcresRequestError("Not a real secret.", 400);
  const itemId: SecretItemId = itemIdInput;
  const profile = await ensureProfile(token);

  const held = await readStackAcresSecretLedgerQty(profile.id, itemId);
  if (held < 1) {
    throw await refusal(profile.id, now, `You have no ${SECRET_ITEM_CATALOGUE[itemId].label} to donate.`);
  }

  const remaining = await adjustStackAcresSecretLedger(profile.id, itemId, -1);
  if (remaining === null) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  try {
    // False means it was donated before; the item is spent either way. Only a throw is refunded.
    await markStackAcresDonated(profile.id, itemId);
  } catch (error) {
    const onShow = async () => (await readStackAcresMuseum(profile.id)).includes(itemId);
    await undoUnlessSaved(error, onShow, () => adjustStackAcresSecretLedger(profile.id, itemId, 1));
  }

  return view(profile, now);
}

/** Refused while a boost is armed: a second one would be invisible, and the item wasted. */
export async function consumeStackAcresSecretItem(
  token: string,
  itemIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isSecretItemId(itemIdInput)) throw new StackAcresRequestError("Not a real secret.", 400);
  const itemId: SecretItemId = itemIdInput;
  const profile = await ensureProfile(token);

  const alreadyArmed = await readStackAcresSecretLedgerQty(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY);
  if (alreadyArmed >= 1) {
    throw await refusal(profile.id, now, "You already have a lucky boost armed for your next harvest.");
  }

  const held = await readStackAcresSecretLedgerQty(profile.id, itemId);
  if (held < 1) {
    throw await refusal(profile.id, now, `You have no ${SECRET_ITEM_CATALOGUE[itemId].label} to use.`);
  }

  const remaining = await adjustStackAcresSecretLedger(profile.id, itemId, -1);
  if (remaining === null) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  let armed: number | null = 1;
  try {
    armed = await adjustStackAcresSecretLedger(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY, 1);
  } catch (error) {
    const isArmed = async () => (await readStackAcresSecretLedgerQty(profile.id, STACKACRES_DICE_BOOST_ARMED_KEY)) >= 1;
    await undoUnlessSaved(error, isArmed, () => adjustStackAcresSecretLedger(profile.id, itemId, 1));
  }
  if (armed === null) {
    await adjustStackAcresSecretLedger(profile.id, itemId, 1).catch(() => null);
    throw await refusal(profile.id, now, "Could not arm that boost.");
  }

  return view(profile, now);
}

export async function tradeStackAcresSecretItemToRay(
  token: string,
  itemIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isSecretItemId(itemIdInput)) throw new StackAcresRequestError("Not a real secret.", 400);
  const itemId: SecretItemId = itemIdInput;
  const profile = await ensureProfile(token);

  const held = await readStackAcresSecretLedgerQty(profile.id, itemId);
  if (held < 1) {
    throw await refusal(profile.id, now, `You have no ${SECRET_ITEM_CATALOGUE[itemId].label} to trade.`);
  }

  const day = stackacresExchangeDay(now);
  const [land, capacity, upkeepPaid, cropFieldsUnlocked, acres] = await Promise.all([
    readLand(profile.id),
    readStackAcresCapacity(profile.id),
    readStackAcresUpkeep(profile.id, day),
    readStackAcresCropFieldsUnlocked(profile.id),
    listStackAcresAcres(profile.id),
  ]);
  const fee = upkeepState(
    unlockedPlotCount(land.sectors, capacity, cropFieldsUnlocked),
    upkeepPaid,
    boughtAcreCount(acres),
  ).fee;
  const target = nextUpkeepPaidAfterDiceTrade(upkeepPaid, fee);
  if (target <= upkeepPaid) {
    throw await refusal(profile.id, now, "There is no Land Maintenance owed today to wipe.");
  }

  const remaining = await adjustStackAcresSecretLedger(profile.id, itemId, -1);
  if (remaining === null) {
    throw await refusal(profile.id, now, "That moved on.");
  }

  let raised = true;
  try {
    raised = await raiseStackAcresUpkeep(profile.id, day, target);
  } catch (error) {
    const isPaid = async () => (await readStackAcresUpkeep(profile.id, day)) >= target;
    await undoUnlessSaved(error, isPaid, () => adjustStackAcresSecretLedger(profile.id, itemId, 1));
  }
  if (!raised) {
    await adjustStackAcresSecretLedger(profile.id, itemId, 1).catch(() => null);
    throw await refusal(profile.id, now, "That moved on.");
  }

  return view(profile, now);
}
