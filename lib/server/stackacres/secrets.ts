import "server-only";

/**
 * Hidden spots in the yard. A tap on one counts toward the travelers' "Find hidden spots" steps, once per spot
 * per UTC day.
 */

import { type HiddenZoneId, isHiddenZoneId, secretZoneAttemptKey } from "@/lib/stackacres/secrets";
import { ensureProfile } from "../profile-store";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import { adjustStackAcresSecretLedger, readStackAcresSecretLedgerQty } from "../stackacres-store";
import { recordStoryEvents, StackAcresRequestError, type StackAcresView, view } from "./core";

/** The spot is marked before the story hears of it, so two taps at once count as one. */
export async function tapStackAcresSecretZone(
  token: string,
  zoneIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isHiddenZoneId(zoneIdInput)) {
    throw new StackAcresRequestError("There is nothing to find there.", 400);
  }
  const zoneId: HiddenZoneId = zoneIdInput;
  const profile = await ensureProfile(token);
  const attemptKey = secretZoneAttemptKey(zoneId, stackacresExchangeDay(now));

  if ((await readStackAcresSecretLedgerQty(profile.id, attemptKey)) < 1) {
    // Past 1 means another tap marked it first, and that one tells the story.
    const marked = await adjustStackAcresSecretLedger(profile.id, attemptKey, 1);
    if (marked === 1) await recordStoryEvents(profile.id, [{ kind: "secret-zone-tapped", zoneId }], now);
  }
  return view(profile, now);
}
