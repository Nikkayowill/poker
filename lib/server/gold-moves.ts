import "server-only";
import { randomUUID } from "crypto";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  confirmGoldDebitLedgered,
  creditGoldByProfileLedgered,
  ensureProfile,
  spendStakeLedgered,
} from "./profile-store";

const ATTEMPTS = 3;
const RETRY_MS = 150;

/** The last failure is thrown. */
async function retrying<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS * 2 ** (attempt - 1)));
    }
  }
}

/**
 * Pays Gold a player is owed for something already settled, and returns the new balance. `key` must name that one
 * debt and nothing else: it is what lets a failed credit be tried again without paying twice. Never throws, because
 * the settlement stands either way; the log line has everything needed to pay it by hand.
 */
export async function payOwedGold(profileId: string, gold: number, key: string, reason: string): Promise<number | null> {
  if (gold <= 0) return null;
  try {
    return await retrying(async () => {
      const paid = await creditGoldByProfileLedgered(profileId, gold, key, reason);
      if (!paid.success) throw new Error("Profile not found.");
      return paid.goldBalance;
    });
  } catch (error) {
    console.error("gold.owed_credit_failed", { profileId, gold, key, reason, error });
    return null;
  }
}

/** Turns a released seat's chips back into Gold. Seats carry a session token, so the profile is looked up here. */
export async function cashOutSeat(ownerToken: string, gold: number, key: string): Promise<PlayerProfile | null> {
  if (gold <= 0) return null;
  try {
    const owner = await retrying(() => ensureProfile(ownerToken));
    const goldBalance = await payOwedGold(owner.id, gold, key, "cash_out");
    return goldBalance === null ? null : { ...owner, goldBalance };
  } catch (error) {
    console.error("gold.cash_out_owner_unread", { gold, key, error });
    return null;
  }
}

/**
 * Takes a buy-in, runs `sit`, and gives the buy-in back once if that throws. One cut off part way is refunded by
 * the reconcile sweep. `sit` is not run, and `short` is thrown, when the player can't cover it. A seat that can be
 * left before play keeps the `key` it is given, so its refund and the sweep's are the same credit.
 */
export async function withBuyIn<T>(
  profile: PlayerProfile,
  gold: number,
  reason: string,
  sit: (charged: PlayerProfile, key: string) => Promise<T>,
  short: Error = new Error("Not enough Gold."),
): Promise<{ result: T; profile: PlayerProfile }> {
  const key = `${reason}:${randomUUID()}`;
  const charged = await spendStakeLedgered(profile, gold, key, reason);
  if (!charged) throw short;
  let result: T;
  try {
    result = await sit(charged, key);
  } catch (error) {
    await payOwedGold(profile.id, gold, key, `${reason}_refund`);
    throw error;
  }
  await retrying(() => confirmGoldDebitLedgered(key)).catch((error) =>
    console.error("gold.buy_in_confirm_failed", { profileId: profile.id, gold, key, error }));
  return { result, profile: charged };
}
