import "server-only";
import type { PlayerProfile } from "@/lib/profile/types";
import { ArcadeRequestError } from "./arcade-request";
import { confirmGoldDebitLedgered, creditGoldByProfileLedgered, spendStakeLedgered } from "./profile-store";
import { TableNotJoinable } from "./seated-tables";

/** Paying for a seat at a lobby table: heads-up, Sit & Go or cribbage. */

interface StakedSeat<TTable extends { id: string }> {
  profile: PlayerProfile;
  amount: number;
  /** The stake's ledger id. Every later refund of this seat must use it too. */
  stakeId: string;
  /** Ledger reason for the debit; its refund is `<reason>_refund`. */
  reason: string;
  /** What the Gold was for, as in "You need 500 Gold to join this match." */
  purpose: string;
  /** Finds or opens the table. `opened` means nobody else can be at it yet. */
  table: () => Promise<{ table: TTable; opened: boolean }>;
  claim: (table: TTable) => Promise<unknown>;
  seats: (tableId: string) => Promise<{ playerId: string }[]>;
  cancelEmpty: (tableId: string, hostId: string) => Promise<unknown>;
}

/**
 * Debits first, because the reconcile cron can refund a stake that bought nothing but nobody can collect one that
 * was never paid. Never throws once the seat is real.
 */
export async function takeStakedSeat<TTable extends { id: string }>(
  seat: StakedSeat<TTable>,
): Promise<{ table: TTable; opened: boolean; profile: PlayerProfile }> {
  const { profile, amount, stakeId, reason } = seat;
  const paid = await spendStakeLedgered(profile, amount, stakeId, reason);
  if (!paid) throw new ArcadeRequestError(`You need ${amount.toLocaleString()} Gold to ${seat.purpose}.`, 400);

  let found: { table: TTable; opened: boolean } | null = null;
  try {
    found = await seat.table();
    await seat.claim(found.table);
  } catch (error) {
    if (!found || !(await claimedAnyway(seat, found.table, error))) {
      await creditGoldByProfileLedgered(profile.id, amount, stakeId, `${reason}_refund`).catch((refundError) => {
        console.error("seat_stake.refund_failed", { stakeId, profileId: profile.id, amount, error: refundError });
      });
      // The table may have been saved without its host. Nobody could ever start or leave it, so clear it.
      if (found?.opened) await seat.cancelEmpty(found.table.id, profile.id).catch(() => null);
      throw error;
    }
  }

  await confirmStake(stakeId);
  return { ...found, profile: paid };
}

/**
 * A claim that failed without being refused may still have been saved with only its reply lost. Refunding that one
 * would leave the player seated for free. If even the lookup fails, throw and leave the stake to the reconcile cron.
 */
async function claimedAnyway<TTable extends { id: string }>(
  { profile, stakeId, seats }: StakedSeat<TTable>,
  table: TTable,
  error: unknown,
): Promise<boolean> {
  if (error instanceof TableNotJoinable) return false;
  try {
    return (await seats(table.id)).some((seated) => seated.playerId === profile.id);
  } catch (lookupError) {
    console.error("seat_stake.lookup_failed", { stakeId, profileId: profile.id, tableId: table.id, error: lookupError });
    throw error;
  }
}

/** Marks a stake as spent, so the reconcile cron leaves it alone. Never throws. */
export async function confirmStake(stakeId: string | null): Promise<void> {
  if (!stakeId) return;
  await confirmGoldDebitLedgered(stakeId).catch((error: unknown) => {
    console.error("seat_stake.confirm_failed", { stakeId, error });
  });
}
