import "server-only";
import { heldMemory } from "./stackacres-memory";

import { randomUUID } from "node:crypto";
import { creditGoldByProfileLedgered } from "./profile-store";
import { currentStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { adjustStackAcresInventory, takeStackAcresUpkeep } from "./stackacres-store";
import { adminClient } from "./supabase-admin";
import { isStackAcresCrop } from "@/lib/stackacres/catalogue";
import { CROP_FULL_PAY_GOLD, CROP_PAY_AFTER_PERCENT, cropSaleGold } from "@/lib/stackacres/crop-pay";
import { addCropGoldInMemory, cropGoldInMemory } from "./stackacres-player-limits";
import type { MachineItemId } from "@/lib/stackacres/machine-items";

/**
 * Recording a sale moves the goods and writes a receipt in one step. Paying it is separate and keyed on the
 * receipt, so it can be retried safely.
 */

interface SaleReceipt {
  id: string;
  profile_id: string;
  key: string;
  buyer: string;
  item: MachineItemId;
  quantity: number;
  gross: number;
  net: number;
  paid_at: string | null;
}

export interface SaleRequest {
  farmProfileId: string;
  key: string;
  buyer: string;
  item: MachineItemId;
  quantity: number;
  price: number;
  day: string;
  fee: number;
}

type SaleRecord =
  | { kind: "sold" | "replay"; receipt: SaleReceipt }
  | { kind: "conflict" | "short" | "stale" };

const receipts = heldMemory("Sales", () => new Map<string, SaleReceipt>());
const queues = heldMemory("SaleQueues", () => new Map<string, Promise<unknown>>());

async function recordInMemory(sale: SaleRequest): Promise<SaleRecord> {
  const id = `${sale.farmProfileId}:${sale.key}`;
  const prior = receipts.get(id);
  if (prior) {
    const same = prior.buyer === sale.buyer && prior.item === sale.item && prior.quantity === sale.quantity;
    return same ? { kind: "replay", receipt: prior } : { kind: "conflict" };
  }
  if ((await adjustStackAcresInventory(sale.farmProfileId, sale.item, -sale.quantity)) === null) return { kind: "short" };
  const crop = isStackAcresCrop(sale.item);
  const gross = crop
    ? cropSaleGold(sale.price, sale.quantity, cropGoldInMemory(sale.farmProfileId, sale.day))
    : sale.price * sale.quantity;
  if (crop) addCropGoldInMemory(sale.farmProfileId, sale.day, gross);
  const upkeep = await takeStackAcresUpkeep(sale.farmProfileId, sale.day, sale.fee, gross);
  const receipt: SaleReceipt = {
    id: randomUUID(), profile_id: sale.farmProfileId, key: sale.key, buyer: sale.buyer, item: sale.item,
    quantity: sale.quantity, gross, net: gross - upkeep, paid_at: null,
  };
  receipts.set(id, receipt);
  return { kind: "sold", receipt };
}

export async function recordStackAcresSale(sale: SaleRequest): Promise<SaleRecord> {
  const db = adminClient();
  if (!db) {
    // One at a time per farm, which the database does with a row lock.
    const turn = (queues.get(sale.farmProfileId) ?? Promise.resolve()).then(() => recordInMemory(sale));
    queues.set(sale.farmProfileId, turn.catch(() => undefined));
    return turn;
  }
  const crop = isStackAcresCrop(sale.item);
  const { data, error } = await db.rpc("record_stackacres_sale_v2", {
    p_farm: sale.farmProfileId,
    p_generation: currentStackAcresSaveSlot()?.generation || null,
    p_key: sale.key,
    p_buyer: sale.buyer,
    p_item: sale.item,
    p_quantity: sale.quantity,
    p_price: sale.price,
    p_day: sale.day,
    p_fee: sale.fee,
    p_crop_full: crop ? CROP_FULL_PAY_GOLD : null,
    p_crop_percent: crop ? CROP_PAY_AFTER_PERCENT : null,
  });
  if (error || !data) throw new Error(`Could not record that sale: ${error?.message ?? "no answer"}`);
  return data as SaleRecord;
}

/** Credits a recorded sale once. `walletProfileId` may be a save's farm profile when its owner is already known. */
export async function payStackAcresSale(receipt: SaleReceipt, walletProfileId: string): Promise<void> {
  if (receipt.paid_at) return;
  if (receipt.net > 0) {
    const paid = await creditGoldByProfileLedgered(walletProfileId, receipt.net, `stackacres-sell:${receipt.id}`, "stackacres_sell");
    if (!paid.success) throw new Error("Could not pay that sale.");
  }
  const at = new Date().toISOString();
  const db = adminClient();
  if (!db) {
    receipts.set(`${receipt.profile_id}:${receipt.key}`, { ...receipt, paid_at: at });
    return;
  }
  const { error } = await db.from("stackacres_sale_receipts").update({ paid_at: at }).eq("id", receipt.id);
  if (error) throw new Error(`Could not close that sale: ${error.message}`);
}

export async function stackAcresWalletOf(farmProfileId: string): Promise<string> {
  const db = adminClient();
  if (!db) return farmProfileId;
  const { data, error } = await db.from("stackacres_save_slots").select("owner_profile_id")
    .eq("farm_profile_id", farmProfileId).maybeSingle();
  if (error) throw new Error(`Could not find that farm's wallet: ${error.message}`);
  return (data as { owner_profile_id: string } | null)?.owner_profile_id ?? farmProfileId;
}

/** Pays every recorded sale still waiting, for one farm or (the nightly job) all of them. Throws if any fails. */
export async function settlePendingStackAcresSales(farmProfileId?: string): Promise<{ found: number; paid: number }> {
  const db = adminClient();
  let found = 0;
  let paid = 0;
  for (;;) {
    let pending: SaleReceipt[];
    if (!db) {
      pending = [...receipts.values()].filter((r) => !r.paid_at && (!farmProfileId || r.profile_id === farmProfileId));
    } else {
      let query = db.from("stackacres_sale_receipts").select("*").is("paid_at", null).order("created_at").limit(500);
      if (farmProfileId) query = query.eq("profile_id", farmProfileId);
      const { data, error } = await query;
      if (error) throw new Error(`Could not load waiting sales: ${error.message}`);
      pending = (data ?? []) as SaleReceipt[];
    }
    let pagePaid = 0;
    for (const receipt of pending) {
      try {
        await payStackAcresSale(receipt, await stackAcresWalletOf(receipt.profile_id));
        pagePaid += 1;
      } catch (error) {
        console.error("stackacres.sale_payment_failed", { receipt: receipt.id, error });
      }
    }
    found += pending.length;
    paid += pagePaid;
    if (pagePaid < pending.length) throw new Error("Some sales are still waiting to be paid.");
    if (!db || pending.length < 500) return { found, paid };
  }
}
