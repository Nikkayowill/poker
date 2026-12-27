import "server-only";

import { isStackAcresCrop, type SeedStock, type StackAcresCrop } from "@/lib/stackacres/catalogue";
import { adminClient } from "./supabase-admin";

export type { SeedStock } from "@/lib/stackacres/catalogue";

declare global {
  var __riverRoomStackAcresSeedStock: Map<string, Map<StackAcresCrop, number>> | undefined;
}

const memorySeedStock =
  globalThis.__riverRoomStackAcresSeedStock ?? new Map<string, Map<StackAcresCrop, number>>();
globalThis.__riverRoomStackAcresSeedStock = memorySeedStock;

export function __resetStackAcresSeedStockForTest(): void {
  memorySeedStock.clear();
}

function memoryStock(profileId: string): Map<StackAcresCrop, number> {
  let held = memorySeedStock.get(profileId);
  if (!held) {
    held = new Map<StackAcresCrop, number>();
    memorySeedStock.set(profileId, held);
  }
  return held;
}

export function stackAcresSeedStockFromBatchRows(rows: { crop: string; quantity: number | string }[]): SeedStock {
  const out: SeedStock = {};
  for (const row of rows) {
    // Dropped, not mapped to a known crop, which would hand out free seed.
    if (isStackAcresCrop(row.crop)) out[row.crop] = Number(row.quantity);
  }
  return out;
}

export async function readStackAcresSeedStock(profileId: string): Promise<SeedStock> {
  const supabase = adminClient();
  if (!supabase) {
    return Object.fromEntries(memoryStock(profileId)) as SeedStock;
  }
  const { data, error } = await supabase
    .from("homestead_seed_stock")
    .select("crop, quantity")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read the seed shelf: ${error.message}`);
  return stackAcresSeedStockFromBatchRows((data ?? []) as { crop: string; quantity: number | string }[]);
}

/** Null when it would go below zero. */
export async function adjustStackAcresSeedStock(
  profileId: string,
  crop: StackAcresCrop,
  delta: number,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const held = memoryStock(profileId);
    const next = (held.get(crop) ?? 0) + delta;
    if (next < 0) return null;
    held.set(crop, next);
    return next;
  }
  const { data, error } = await supabase.rpc("adjust_homestead_seed_stock", {
    p_profile_id: profileId,
    p_crop: crop,
    p_delta: delta,
  });
  if (error) {
    // 23514 is the quantity CHECK refusing to go negative.
    if (error.code === "23514") return null;
    throw new Error(`Could not move that seed stock: ${error.message}`);
  }
  return typeof data === "number" ? data : Number(data);
}
