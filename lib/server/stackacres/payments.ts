import "server-only";

/**
 * Moving Gold and goods safely: retries, giving things back when a write fails, receipts for payouts, and
 * `payForChange`, the one path every purchase that costs Gold goes through.
 */

import type { MachineItemId } from "@/lib/stackacres/machine-items";
import { adjustStackAcresInventory, creditStackAcresHarvest } from "../stackacres-store";
import { currentStackAcresSaveSlot } from "../stackacres-save-slot-context";
import { settlePendingStackAcresSales } from "../stackacres-sale-store";
import {
  type PayoutReceipt,
  type PayoutRequest,
  type PayoutSource,
  payStackAcresPayout,
  recordStackAcresPayout,
  settlePendingStackAcresPayouts,
} from "../stackacres-payout-store";
import { stackacresUpkeepDay } from "@/lib/stackacres/upkeep";
import { ArcadeRequestError } from "../arcade-request";
import { SAVE_GONE_REASON } from "@/lib/stackacres/save-visit";
import {
  confirmGoldDebitLedgered,
  creditGoldByProfileLedgered,
  FARM_SAVE_GONE,
  spendGoldByProfileLedgered,
} from "../profile-store";
import { randomUUID } from "node:crypto";
import { markActionFinished, refusal, StackAcresRequestError, withRound } from "./core";

/** Nothing else would put these goods right, so it tries three times. */
export async function threeTries<T>(run: () => Promise<T>, failed: (attempt: number, error: unknown) => void): Promise<T | null> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      failed(attempt, error);
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 150));
    }
  }
  return null;
}

/**
 * One of the database's all-or-nothing saves, tried three times under one key: a try that landed without an answer
 * is answered again, not made again. Null when no try was answered. `saved` is null when the database has no such
 * function, and then nothing was written.
 */
export async function savedAtOnce<T>(
  what: string,
  about: Record<string, unknown>,
  save: (key: string) => Promise<T | null>,
  key: string = randomUUID(),
): Promise<{ saved: T | null } | null> {
  return threeTries(
    async () => ({ saved: await save(key) }),
    (attempt, error) => console.error(`stackacres.${what}_failed`, { ...about, attempt, error }),
  );
}

const SIDE_BY_SIDE = 8;

/**
 * Runs a guarded write for each entry, a few at a time: one after another, a full field was a database wait per crop.
 * One failure doesn't stop the rest. It throws only when something failed and nothing `took`.
 */
export async function sideBySide<T, R>(
  entries: readonly T[],
  write: (entry: T) => Promise<R>,
  took: (result: R) => boolean,
  failed: (entry: T, error: unknown) => void,
): Promise<{ entry: T; result: R | null }[]> {
  const done: { entry: T; result: R | null }[] = [];
  const errors: unknown[] = [];
  for (let from = 0; from < entries.length; from += SIDE_BY_SIDE) {
    const batch = entries.slice(from, from + SIDE_BY_SIDE);
    const answers = await Promise.allSettled(batch.map((entry) => write(entry)));
    answers.forEach((answer, i) => {
      if (answer.status === "rejected") {
        errors.push(answer.reason);
        failed(batch[i], answer.reason);
      }
      done.push({ entry: batch[i], result: answer.status === "fulfilled" ? answer.value : null });
    });
  }
  if (errors.length > 0 && !done.some(({ result }) => result !== null && took(result))) throw errors[0];
  return done;
}

/**
 * Puts goods back after an action failed. Never throws. All of them go back together under one key, so a try that
 * landed without an answer is not handed back twice.
 */
export async function returnItems(
  profileId: string,
  items: readonly { readonly item: MachineItemId; readonly quantity: number }[],
): Promise<void> {
  const owed = items.filter(({ quantity }) => quantity > 0);
  if (owed.length === 0) return;
  const key = randomUUID();
  await threeTries(
    () => creditStackAcresHarvest(profileId, owed, key),
    (attempt, error) => console.error("stackacres.item_refund_failed", { profileId, items: owed, attempt, error }),
  );
}

/**
 * After a step that was already paid for in goods failed. A save can land and only its answer be lost, and giving
 * the goods back then would double them: if it was saved anyway this returns, otherwise it undoes and throws.
 */
export async function undoUnlessSaved(error: unknown, saved: () => Promise<boolean>, undo: () => Promise<unknown>): Promise<void> {
  if (!(error instanceof StackAcresRequestError) && (await saved().catch(() => false))) return;
  await undo().catch((failed: unknown) => console.error("stackacres.undo_failed", { failed }));
  throw error;
}

/**
 * Shelves goods whose source is already used up: a cleared bed, a finished machine. All of them land or none do, so
 * it tries three times. Null when it never worked, with the goods logged for a manual credit.
 */
export async function creditGoods(
  profileId: string,
  credits: readonly { readonly item: MachineItemId; readonly quantity: number }[],
): Promise<number | null> {
  // One key for all three tries, so a try that landed without an answer is not shelved again.
  const key = randomUUID();
  return threeTries(
    () => creditStackAcresHarvest(profileId, credits, key),
    (attempt, error) => console.error("stackacres.harvest_credit_failed", { profileId, credits, attempt, error }),
  );
}

type Shelf = Partial<Record<MachineItemId, number>>;

/** Fills a shelf, and can tell afterwards whether that was saved. The version rules out goods that were there before. */
export function shelfFill(item: MachineItemId, quantity: number, read: () => Promise<{ version: number; shelf: Shelf } | null>) {
  let from = Number.POSITIVE_INFINITY;
  let to = 0;
  return {
    fill: (version: number, shelf: Shelf): Shelf => {
      from = version;
      to = (shelf[item] ?? 0) + quantity;
      return { ...shelf, [item]: to };
    },
    saved: async (): Promise<boolean> => {
      const now = await read();
      return now !== null && now.version > from && (now.shelf[item] ?? 0) >= to;
    },
  };
}

/**
 * For a ledger key built from farm state. Deleting slot 1 keeps the profile id and restarts that state, but the
 * ledger keeps every old key, so without the generation the new farm's payout or charge reads as already made.
 */
export function ledgerScope(farmProfileId: string): string {
  const generation = currentStackAcresSaveSlot()?.generation;
  return generation ? `${farmProfileId}:${generation}` : farmProfileId;
}

/** Finishes any sale or payout an earlier request recorded but could not pay. Never blocks the action. */
export async function finishPendingPayments(farmProfileId: string): Promise<void> {
  for (const settle of [settlePendingStackAcresSales, settlePendingStackAcresPayouts]) {
    await settle(farmProfileId).catch((error: unknown) => console.error("stackacres.pending_payments_failed", { farmProfileId, error }));
  }
}

/** Empties a source and writes the receipt for it. Null when another request got there first. */
export async function recordPayout(
  farmProfileId: string,
  now: Date,
  payout: Pick<PayoutRequest, "kind" | "source" | "gross" | "fee">,
): Promise<PayoutReceipt | null> {
  const record = await recordStackAcresPayout({ ...payout, farmProfileId, now, day: stackacresUpkeepDay(now) });
  if (record.kind === "stale") {
    throw new ArcadeRequestError<never, typeof SAVE_GONE_REASON>(FARM_SAVE_GONE, 409, { reason: SAVE_GONE_REASON });
  }
  if (record.kind === "short") {
    throw await refusal(farmProfileId, now, "Not enough on hand.");
  }
  return "receipt" in record ? record.receipt : null;
}

/** A till's write: the same version-guarded save, with the receipt written alongside it. */
export function tillPayout<State>(now: Date, kind: string, type: "lounge" | "grocery" | "restaurant", pay: () => number) {
  let written: PayoutReceipt | null = null;
  return {
    write: async (profileId: string, version: number, next: Omit<State, "version">): Promise<boolean> => {
      const source = { type, version, next } as unknown as PayoutSource;
      written = await recordPayout(profileId, now, { kind, source, gross: pay(), fee: 0 });
      return written !== null;
    },
    receipt: (): PayoutReceipt => {
      if (!written) throw new Error("The till was emptied without a receipt.");
      return written;
    },
  };
}

export const PAYOUT_OWED = "Your payout is saved and will be paid shortly.";

/** Pays a receipt now. If it can't, the receipt stays owed and is paid later, so nothing is lost. */
export async function payReceipt(receipt: PayoutReceipt, walletProfileId: string): Promise<void> {
  try {
    await payStackAcresPayout(receipt, walletProfileId);
  } catch (error) {
    // 500, not 503: resending would find the source already empty.
    console.error("stackacres.payout_unfinished", { receipt: receipt.id, error });
    throw new StackAcresRequestError(PAYOUT_OWED, 500);
  }
}

/**
 * Credited under the spend's own correlation id, so it lands once and the nightly orphan sweep
 * (reconcileOrphanedGoldDebits) sees the debit as settled instead of refunding it again.
 */
export async function refundGoldLedgered(profileId: string, gold: number, spent: string): Promise<void> {
  if (gold <= 0) return;
  // Safe to repeat: the ledger pays one refund per purchase. If all three fail, the nightly sweep pays it.
  await threeTries(
    () => creditGoldByProfileLedgered(profileId, gold, spent, "stackacres_refund"),
    (attempt, error) => console.error("stackacres.refund_failed", { profileId, gold, spent, attempt, error }),
  );
}

/** Without this the nightly orphan sweep treats the debit as stranded and hands the Gold back. */
export async function confirmGoldSpent(spent: string): Promise<void> {
  await confirmGoldDebitLedgered(spent)
    .catch(() => confirmGoldDebitLedgered(spent))
    .catch((error) => console.error("stackacres.confirm_failed", { spent, error }));
}

interface FarmPurchase {
  gold: number;
  /** The ledger's name for it. */
  reason: string;
  /** What a player who can't afford it is told. */
  short: string;
  /** Throws if the change didn't happen. */
  change: () => Promise<unknown>;
  /**
   * Asked when `change` failed without an answer: was it made anyway? Null means nobody can tell, and then the Gold
   * stays spent, because refunding could hand the thing out free.
   */
  landed: () => Promise<boolean | null>;
  /** Hands back whatever else was already taken for it. */
  giveBack?: () => Promise<void>;
}

/**
 * Every farm purchase: takes the Gold, makes the change it pays for, and returns the Gold once if the change isn't
 * made. A purchase cut off part way is refunded by the nightly sweep.
 */
export async function payForChange(profileId: string, now: Date, purchase: FarmPurchase): Promise<void> {
  const { gold, reason, short, change, landed, giveBack } = purchase;
  const spent = `${reason}:${profileId}:${randomUUID()}`;
  try {
    const paid = await spendGoldByProfileLedgered(profileId, gold, spent, reason);
    if (!paid.success) throw await refusal(profileId, now, short, 400);
  } catch (error) {
    await giveBack?.();
    throw error;
  }
  try {
    await change();
  } catch (error) {
    const made = error instanceof StackAcresRequestError ? false : await landed().catch(() => null);
    if (made === false) {
      await refundGoldLedgered(profileId, gold, spent);
      await giveBack?.();
      throw await withRound(profileId, now, error);
    }
    if (made === null) {
      markActionFinished();
      await confirmGoldSpent(spent);
      // 500, not 503: the browser resends a 503, the resend is answered as finished, and this warning is never seen.
      throw new StackAcresRequestError("Couldn't confirm that went through. Reload to see where it stands.", 500);
    }
  }
  markActionFinished();
  await confirmGoldSpent(spent);
}

/** Takes gathered materials and returns the undo. A short line puts back whatever already left. */
export async function spendStackAcresMaterials(
  profileId: string,
  materials: readonly { readonly item: MachineItemId; readonly quantity: number }[],
  now: Date,
  short: (material: { readonly item: MachineItemId; readonly quantity: number }) => string,
): Promise<{ refund: () => Promise<void> }> {
  const taken: { readonly item: MachineItemId; readonly quantity: number }[] = [];
  const refund = () => returnItems(profileId, taken);
  for (const material of materials) {
    const remaining = await adjustStackAcresInventory(profileId, material.item, -material.quantity).catch(async (error) => {
      await refund();
      throw error;
    });
    if (remaining === null) {
      await refund();
      throw await refusal(profileId, now, short(material), 400);
    }
    taken.push(material);
  }
  return { refund };
}
