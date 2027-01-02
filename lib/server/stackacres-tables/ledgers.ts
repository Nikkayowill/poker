import "server-only";

/**
 * Two ledgers: the harvest record, written and never read by the game, and the secret ledger of once-only farm
 * flags.
 */

import { farmMemory } from "../stackacres-memory";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import { adminClient } from "../supabase-admin";
import { HOMESTEAD_CAT_FLAG } from "@/lib/stackacres/pets";
import { MARKET_BOOTH_FLAG, MARKET_BOOTH_WOOD, SELLING_LICENSE_FLAG } from "@/lib/stackacres/town-trade";
import { memoryInventory } from "./inventory";

export const memoryHarvests = farmMemory("Harvests", () => [] as StackAcresHarvestEntry[]);

export interface StackAcresHarvestEntry {
  profileId: string;
  unitId: string;
  stock: StackAcresStock;
  /** Notional when `permanent` is true; it cannot be 0 because the column carries `check (stake > 0)`. */
  stake: number;
  payout: number;
  startedAt: string;
  collectedAt: string;
  permanent: boolean;
}

/** Best-effort: a ledger failure must never fail a settled collection. */
export async function recordStackAcresHarvests(entries: readonly StackAcresHarvestEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const supabase = adminClient();
  if (!supabase) {
    memoryHarvests.push(...entries.map((entry) => ({ ...entry })));
    return;
  }

  const { error } = await supabase.from("homestead_harvests").insert(
    entries.map((entry) => ({
      profile_id: entry.profileId,
      unit_id: entry.unitId,
      stock: entry.stock,
      stake: entry.stake,
      payout: entry.payout,
      started_at: entry.startedAt,
      collected_at: entry.collectedAt,
      permanent: entry.permanent,
    })),
  );
  if (error) console.error("stackacres.harvest_ledger_failed", { entries, error });
}

/** A different table from `memoryInventory`: `homestead_secret_ledger`, not `homestead_processing_inventory`. */
export const memoryStackAcresSecretLedger = farmMemory("SecretLedger", () => new Map<string, number>());

export function stackAcresSecretLedgerQtyFromBatchRows(
  rows: { item_id: string; quantity: number | string }[],
  itemId: string,
): number {
  const row = rows.find((entry) => entry.item_id === itemId);
  return row ? Number(row.quantity) : 0;
}

/** Sets a once-only farm flag in the secret ledger. True only for the call that set it. */
export async function recordStackAcresFlag(profileId: string, itemId: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${itemId}`;
    if (memoryStackAcresSecretLedger.has(key)) return false;
    memoryStackAcresSecretLedger.set(key, 1);
    return true;
  }
  const { data, error } = await supabase
    .from("homestead_secret_ledger")
    .upsert({ profile_id: profileId, item_id: itemId, quantity: 1 }, { onConflict: "profile_id,item_id", ignoreDuplicates: true })
    .select("item_id");
  if (error) throw new Error(`Could not save that: ${error.message}`);
  return (data?.length ?? 0) > 0;
}

/** Grants the cat once, including when a previously paid request is retried. */
export async function recordStackAcresCat(profileId: string): Promise<void> {
  await recordStackAcresFlag(profileId, HOMESTEAD_CAT_FLAG);
}

export async function readStackAcresSecretLedgerQty(profileId: string, itemId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryStackAcresSecretLedger.get(`${profileId}:${itemId}`) ?? 0;

  const { data, error } = await supabase
    .from("homestead_secret_ledger")
    .select("quantity")
    .eq("profile_id", profileId)
    .eq("item_id", itemId)
    .maybeSingle();
  if (error) throw new Error(`Could not read that: ${error.message}`);
  return stackAcresSecretLedgerQtyFromBatchRows(
    data ? [{ item_id: itemId, quantity: (data as { quantity: number | string }).quantity }] : [],
    itemId,
  );
}

/** Null when it would go below zero. Only that CHECK violation reads as a refusal; any other error throws. */
export async function adjustStackAcresSecretLedger(
  profileId: string,
  itemId: string,
  delta: number,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${itemId}`;
    const current = memoryStackAcresSecretLedger.get(key) ?? 0;
    const next = current + delta;
    if (next < 0) return null;
    memoryStackAcresSecretLedger.set(key, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_secret_ledger", {
    p_profile_id: profileId,
    p_item_id: itemId,
    p_delta: delta,
  });
  if (error) {
    if (error.code === "23514") return null;
    throw new Error(`Could not update your secrets: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

export async function buildStackAcresMarketBooth(profileId: string): Promise<"built" | "unlicensed" | "short"> {
  const supabase = adminClient();
  if (!supabase) {
    const license = `${profileId}:${SELLING_LICENSE_FLAG}`;
    const booth = `${profileId}:${MARKET_BOOTH_FLAG}`;
    const wood = `${profileId}:wood`;
    if (!memoryStackAcresSecretLedger.has(license)) return "unlicensed";
    if (memoryStackAcresSecretLedger.has(booth)) return "built";
    const available = memoryInventory.get(wood) ?? 0;
    if (available < MARKET_BOOTH_WOOD) return "short";
    memoryInventory.set(wood, available - MARKET_BOOTH_WOOD);
    memoryStackAcresSecretLedger.set(booth, 1);
    return "built";
  }
  const { data, error } = await supabase.rpc("build_homestead_market_booth", {
    p_profile_id: profileId,
    p_wood: MARKET_BOOTH_WOOD,
  });
  if (error || (data !== "built" && data !== "unlicensed" && data !== "short")) {
    throw new Error(`Could not build the booth: ${error?.message ?? "no answer"}`);
  }
  return data;
}
