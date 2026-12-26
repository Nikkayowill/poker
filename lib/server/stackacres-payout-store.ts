import "server-only";

import { SAVE_GONE_REASON } from "@/lib/stackacres/save-visit";
import { ArcadeRequestError } from "./arcade-request";
import { FARM_SAVE_GONE } from "./profile-store";
import { randomUUID } from "node:crypto";
import type { FarmBoardPeriodKind, StoredFarmBoard } from "@/lib/stackacres/farm-board";
import type { GroceryState } from "@/lib/stackacres/grocery";
import type { LoungeState } from "@/lib/stackacres/lounge";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import { creditGoldByProfileLedgered } from "./profile-store";
import { writeStackAcresFarmBoard } from "./stackacres-farm-board-store";
import { groceryRow, writeGrocery } from "./stackacres-grocery-store";
import { loungeRow, writeLounge } from "./stackacres-lounge-store";
import { restaurantRow, writeRestaurant } from "./stackacres-restaurant-store";
import { stackAcresWalletOf } from "./stackacres-sale-store";
import { currentStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { departBus } from "./stackacres-supply-bus-store";
import {
  adjustStackAcresInfluence,
  adjustStackAcresInventory,
  collectStackAcresUnit,
  collectStackAcresVatManifest,
  fulfillStackAcresContract,
  takeStackAcresUpkeep,
  type StoredContract,
  type StoredStackAcresUnit,
  type StoredVatManifest,
} from "./stackacres-store";
import { adminClient } from "./supabase-admin";

/**
 * Payouts that survive a failed payment. Recording one empties its source and writes a receipt in one step.
 * Paying it is separate and keyed on the receipt, so it can be tried as often as needed. Direct sales do the
 * same in stackacres-sale-store.ts.
 */

export interface PayoutReceipt {
  id: string;
  profile_id: string;
  /** The Gold ledger's reason. */
  kind: string;
  gross: number;
  net: number;
  paid_at: string | null;
}

export type PayoutSource =
  | { type: "lounge"; version: number; next: Omit<LoungeState, "version"> }
  | { type: "grocery"; version: number; next: Omit<GroceryState, "version"> }
  | { type: "restaurant"; version: number; next: Omit<RestaurantState, "version"> }
  | { type: "livestock"; units: StoredStackAcresUnit[] }
  | { type: "aging"; manifest: StoredVatManifest }
  | { type: "contract"; contract: StoredContract }
  | { type: "bus"; cycle: number; version: number; status: "full" | "short"; influence: number }
  | {
      type: "board";
      periodKind: FarmBoardPeriodKind;
      periodStart: string;
      version: number;
      next: StoredFarmBoard;
      code: string;
      influence: number;
    };

export interface PayoutRequest {
  farmProfileId: string;
  kind: string;
  source: PayoutSource;
  gross: number;
  day: string;
  /** Today's land fee, or 0 for a payout that doesn't pay it. */
  fee: number;
  now: Date;
}

export type PayoutRecord =
  | { kind: "recorded"; receipt: PayoutReceipt }
  | { kind: "moved" | "short" | "stale" };

declare global {
  var __riverStackAcresPayouts: Map<string, PayoutReceipt> | undefined;
  var __riverStackAcresPayoutQueues: Map<string, Promise<unknown>> | undefined;
}

const receipts = globalThis.__riverStackAcresPayouts ?? new Map<string, PayoutReceipt>();
globalThis.__riverStackAcresPayouts = receipts;
const queues = globalThis.__riverStackAcresPayoutQueues ?? new Map<string, Promise<unknown>>();
globalThis.__riverStackAcresPayoutQueues = queues;

async function settleInMemory(
  { farmProfileId: farm, source, gross, now }: PayoutRequest,
): Promise<"ok" | "moved" | "short"> {
  const done = (ok: boolean) => (ok ? "ok" : "moved");
  switch (source.type) {
    case "lounge":
      return done(await writeLounge(farm, source.version, source.next));
    case "grocery":
      return done(await writeGrocery(farm, source.version, source.next));
    case "restaurant":
      return done(await writeRestaurant(farm, source.version, source.next));
    case "livestock": {
      let gone = 0;
      for (const unit of source.units) if (await collectStackAcresUnit(unit, now, null, null)) gone += 1;
      return done(gone > 0 && gone === source.units.length);
    }
    case "aging":
      return done((await collectStackAcresVatManifest(source.manifest, now)) !== null);
    case "contract": {
      const { item, quantity, influenceReward } = source.contract;
      if ((await adjustStackAcresInventory(farm, item, -quantity)) === null) return "short";
      if (!(await fulfillStackAcresContract(source.contract))) {
        await adjustStackAcresInventory(farm, item, quantity);
        return "moved";
      }
      await adjustStackAcresInfluence(farm, influenceReward);
      return "ok";
    }
    case "bus": {
      if (!(await departBus(farm, source.cycle, source.version, source.status, gross))) return "moved";
      await adjustStackAcresInfluence(farm, source.influence);
      return "ok";
    }
    case "board": {
      const { periodKind, periodStart, next, version } = source;
      if ((await writeStackAcresFarmBoard(farm, periodKind, periodStart, next, version)) === null) return "moved";
      await adjustStackAcresInfluence(farm, source.influence);
      return "ok";
    }
  }
}

async function recordInMemory(payout: PayoutRequest): Promise<PayoutRecord> {
  const settled = await settleInMemory(payout);
  if (settled !== "ok") return { kind: settled };
  const upkeep = await takeStackAcresUpkeep(payout.farmProfileId, payout.day, payout.fee, payout.gross);
  const receipt: PayoutReceipt = {
    id: randomUUID(), profile_id: payout.farmProfileId, kind: payout.kind,
    gross: payout.gross, net: payout.gross - upkeep, paid_at: null,
  };
  receipts.set(receipt.id, receipt);
  return { kind: "recorded", receipt };
}

/** The source as the database function reads it. */
function sourceParam(source: PayoutSource, now: Date) {
  const till = (version: number, row: object) => ({ type: source.type, version, row });
  switch (source.type) {
    case "lounge":
      return till(source.version, loungeRow(source.next, source.version + 1));
    case "grocery":
      return till(source.version, groceryRow(source.next, source.version + 1));
    case "restaurant":
      return {
        ...till(source.version, restaurantRow(source.next, source.version + 1)),
        type: source.next.shift.venue ?? "restaurant",
      };
    case "livestock":
      return { type: source.type, now: now.toISOString(), units: source.units.map(({ id, version }) => ({ id, version })) };
    case "aging":
      return { type: source.type, now: now.toISOString(), id: source.manifest.id, version: source.manifest.version };
    case "contract":
      return { type: source.type, id: source.contract.id };
    case "bus":
      return { ...source };
    case "board": {
      const { type, periodKind, periodStart, version, next, code, influence } = source;
      return { type, period_kind: periodKind, period_start: periodStart, version, board: next, code, influence };
    }
  }
}

export async function recordStackAcresPayout(payout: PayoutRequest): Promise<PayoutRecord> {
  const db = adminClient();
  if (!db) {
    // One at a time per farm, which the database does with a row lock.
    const turn = (queues.get(payout.farmProfileId) ?? Promise.resolve()).then(() => recordInMemory(payout));
    queues.set(payout.farmProfileId, turn.catch(() => undefined));
    return turn;
  }
  const { data, error } = await db.rpc("record_stackacres_payout", {
    p_farm: payout.farmProfileId,
    p_generation: currentStackAcresSaveSlot()?.generation || null,
    p_kind: payout.kind,
    p_source: sourceParam(payout.source, payout.now),
    p_gross: payout.gross,
    p_day: payout.day,
    p_fee: payout.fee,
  });
  if (error || !data) throw new Error(`Could not record that payout: ${error?.message ?? "no answer"}`);
  return data as PayoutRecord;
}

/** Credits a recorded payout once, trying three times. Throws if it is still owed afterwards. */
export async function payStackAcresPayout(receipt: PayoutReceipt, walletProfileId: string): Promise<void> {
  if (receipt.paid_at) return;
  if (receipt.net > 0) {
    let lastError: unknown = new Error("credit refused");
    let paid = false;
    for (let attempt = 0; attempt < 3 && !paid; attempt += 1) {
      try {
        paid = (await creditGoldByProfileLedgered(walletProfileId, receipt.net, `stackacres-payout:${receipt.id}`, receipt.kind)).success;
      } catch (error) {
        lastError = error;
      }
    }
    if (!paid) throw lastError;
  }
  const at = new Date().toISOString();
  const db = adminClient();
  if (!db) {
    receipts.set(receipt.id, { ...receipt, paid_at: at });
    return;
  }
  const { error } = await db.from("stackacres_payout_receipts").update({ paid_at: at }).eq("id", receipt.id);
  if (error) throw new Error(`Could not close that payout: ${error.message}`);
}

/** Pays every recorded payout still waiting, for one farm or (the nightly job) all of them. Throws if any fails. */
export async function settlePendingStackAcresPayouts(farmProfileId?: string): Promise<{ found: number; paid: number }> {
  const db = adminClient();
  let found = 0;
  let paid = 0;
  for (;;) {
    let pending: PayoutReceipt[];
    if (!db) {
      pending = [...receipts.values()].filter((r) => !r.paid_at && (!farmProfileId || r.profile_id === farmProfileId));
    } else {
      let query = db.from("stackacres_payout_receipts").select("*").is("paid_at", null).order("created_at").limit(500);
      if (farmProfileId) query = query.eq("profile_id", farmProfileId);
      const { data, error } = await query;
      if (error) throw new Error(`Could not load waiting payouts: ${error.message}`);
      pending = (data ?? []) as PayoutReceipt[];
    }
    let pagePaid = 0;
    for (const receipt of pending) {
      try {
        await payStackAcresPayout(receipt, await stackAcresWalletOf(receipt.profile_id));
        pagePaid += 1;
      } catch (error) {
        console.error("stackacres.payout_failed", { receipt: receipt.id, error });
      }
    }
    found += pending.length;
    paid += pagePaid;
    if (pagePaid < pending.length) throw new Error("Some payouts are still waiting to be paid.");
    if (!db || pending.length < 500) return { found, paid };
  }
}

/** The save was replaced or cleared while the request was running. */
export function payoutSaveGone() {
  return new ArcadeRequestError<never, typeof SAVE_GONE_REASON>(FARM_SAVE_GONE, 409, { reason: SAVE_GONE_REASON });
}
