import "server-only";
import { randomUUID } from "crypto";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  creditGoldByProfileLedgered,
  findProfileBySessionToken,
  spendConfirmedGoldByProfile,
} from "./profile-store";

/**
 * Gold crossing between a player's balance and their chips at a cash table. Every move has a ledger row, and every
 * payout is retried under one id, so a late retry cannot pay twice.
 */

const CREDIT_ATTEMPTS = 3;
const CREDIT_RETRY_MS = 150;

interface BuyIn {
  id: string;
  /** The payer, with the buy-in already taken off the balance. */
  profile: PlayerProfile;
  amount: number;
}

async function withRetry<T>(details: Record<string, unknown>, credit: () => Promise<T>): Promise<T | null> {
  for (let attempt = 0; attempt < CREDIT_ATTEMPTS; attempt += 1) {
    try {
      return await credit();
    } catch (error) {
      console.error("table_gold.credit_failed", { ...details, attempt, error });
      if (attempt < CREDIT_ATTEMPTS - 1) {
        await new Promise((resolve) => setTimeout(resolve, CREDIT_RETRY_MS * 2 ** attempt));
      }
    }
  }
  // Enough to pay it by hand.
  console.error("table_gold.credit_lost", details);
  return null;
}

async function credit(profile: PlayerProfile, amount: number, id: string, reason: string): Promise<PlayerProfile> {
  const credited = await creditGoldByProfileLedgered(profile.id, amount, id, reason);
  if (!credited.success) throw new Error("Profile not found.");
  return { ...profile, goldBalance: credited.goldBalance };
}

export async function chargeBuyIn(profile: PlayerProfile, amount: number): Promise<BuyIn> {
  const id = `buy_in:${randomUUID()}`;
  if (!(await spendConfirmedGoldByProfile(profile.id, amount, id, "table_buy_in"))) {
    throw new Error("Not enough Gold.");
  }
  const goldBalance = profile.unlimitedGold ? profile.goldBalance : profile.goldBalance - amount;
  return { id, amount, profile: { ...profile, goldBalance } };
}

/** For a buy-in whose seat was never saved. Null when the Gold could not be returned. */
export async function refundBuyIn({ id, amount, profile }: BuyIn): Promise<PlayerProfile | null> {
  return withRetry({ profileId: profile.id, correlationId: id, amount }, () =>
    credit(profile, amount, id, "table_buy_in_refund"));
}

/**
 * Pays out the chips of a seat that was just given up. `game.version` is the write that released it: a player can
 * sit down at the same table again, so the table alone does not name one payout.
 */
export async function creditCashOut(
  ownerToken: string,
  amount: number,
  game: { id: string; version: number },
): Promise<PlayerProfile | null> {
  if (amount <= 0) return null;
  return withRetry({ gameId: game.id, version: game.version, amount }, async () => {
    const owner = await findProfileBySessionToken(ownerToken);
    if (!owner) throw new Error("Profile not found.");
    return credit(owner, amount, `cashout:${game.id}:${game.version}:${owner.id}`, "cash_out");
  });
}
