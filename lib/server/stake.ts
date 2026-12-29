import "server-only";
import type { PlayerProfile } from "@/lib/profile/types";
import { ArcadeRequestError } from "./arcade-request";
import { confirmGoldDebitLedgered, creditGoldByProfileLedgered, spendStakeLedgered } from "./profile-store";
import { TableNotJoinable } from "./seated-tables";

/** Paying Gold for something that then has to be created: a wagered puzzle, a duel challenge or a seat. */

interface Stake {
  profile: PlayerProfile;
  /** 0 for free play, which moves no Gold. */
  amount: number;
  /** The debit's ledger id. Every later refund of this stake must use it too. */
  stakeId: string;
  /** Ledger reason for the debit; its refund is `<reason>_refund`. */
  reason: string;
  /** What the Gold is for, as in "You need 500 Gold to join this match." */
  purpose: string;
}

/**
 * Debits first: the reconcile cron can refund a stake that bought nothing, but nobody can collect one that was
 * never paid.
 *
 * A create that failed may still have been saved with only its reply lost, and refunding that one would let the
 * player play for free. So `find` looks for it before any refund. If even that fails, the stake is left to the cron.
 */
export async function buyWithStake<T>(
  { profile, amount, stakeId, reason, purpose }: Stake,
  create: () => Promise<T>,
  find: (error: unknown) => Promise<T | null>,
): Promise<{ bought: T; profile: PlayerProfile }> {
  if (amount === 0) return { bought: await create(), profile };
  const paid = await spendStakeLedgered(profile, amount, stakeId, reason);
  if (!paid) throw new ArcadeRequestError(`You need ${amount.toLocaleString()} Gold to ${purpose}.`, 400);

  let bought: T;
  try {
    bought = await create();
  } catch (error) {
    const saved = await find(error).catch((lookupError: unknown) => {
      console.error("stake.lookup_failed", { stakeId, profileId: profile.id, amount, error: lookupError });
      throw error;
    });
    if (!saved) {
      await creditGoldByProfileLedgered(profile.id, amount, stakeId, `${reason}_refund`).catch((refundError) => {
        console.error("stake.refund_failed", { stakeId, profileId: profile.id, amount, error: refundError });
      });
      throw error;
    }
    bought = saved;
  }
  await confirmStake(stakeId);
  return { bought, profile: paid };
}

interface StakedSeat<TTable extends { id: string }> extends Stake {
  /** Finds or opens the table. `opened` means nobody else can be at it yet. */
  table: () => Promise<{ table: TTable; opened: boolean }>;
  claim: (table: TTable) => Promise<unknown>;
  seats: (tableId: string) => Promise<{ playerId: string }[]>;
  cancelEmpty: (tableId: string, hostId: string) => Promise<unknown>;
}

/** Buys a seat at a heads-up, Sit & Go or cribbage table. */
export async function takeStakedSeat<TTable extends { id: string }>(
  seat: StakedSeat<TTable>,
): Promise<{ table: TTable; profile: PlayerProfile }> {
  let found: { table: TTable; opened: boolean } | null = null;
  const claim = async () => {
    found = await seat.table();
    await seat.claim(found.table);
    return found.table;
  };
  const findSeat = async (error: unknown) => {
    // A refusal can mean "already seated", which is a seat some other stake paid for.
    if (!found || error instanceof TableNotJoinable) return null;
    const seated = (await seat.seats(found.table.id)).some((player) => player.playerId === seat.profile.id);
    return seated ? found.table : null;
  };
  try {
    const { bought, profile } = await buyWithStake(seat, claim, findSeat);
    return { table: bought, profile };
  } catch (error) {
    // The table may have been saved without its host. Nobody could ever start or leave it, so clear it.
    const left = found as { table: TTable; opened: boolean } | null;
    if (left?.opened) await seat.cancelEmpty(left.table.id, seat.profile.id).catch(() => null);
    throw error;
  }
}

/** Marks a stake as spent, so the reconcile cron leaves it alone. Never throws. */
export async function confirmStake(stakeId: string | null): Promise<void> {
  if (!stakeId) return;
  await confirmGoldDebitLedgered(stakeId).catch((error: unknown) => {
    console.error("stake.confirm_failed", { stakeId, error });
  });
}
