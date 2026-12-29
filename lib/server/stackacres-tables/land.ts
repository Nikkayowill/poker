import "server-only";

/**
 * Land a farm has: room for stock, cleared sectors, the Crop Fields, the Greenhouse and the day's upkeep.
 */

import { farmMemory } from "../stackacres-memory";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import { adminClient } from "../supabase-admin";
import type { SectorId } from "@/lib/stackacres/sectors";
import { type GreenhouseSite, greenhouseSiteFromRow } from "@/lib/stackacres/greenhouse-site";
import { GREENHOUSE_BUILD_COST } from "@/lib/stackacres/greenhouse";
import { memoryInventory } from "./inventory";
import { memoryUnits } from "./units";

const memoryCapacity = farmMemory("Capacity", () => new Map<string, number>());

export function stackAcresCapacityFromBatchRows(
  rows: { stock: string; extra_slots: number | string }[],
): Partial<Record<StackAcresStock, number>> {
  const out: Partial<Record<StackAcresStock, number>> = {};
  for (const row of rows) {
    out[row.stock as StackAcresStock] = Number(row.extra_slots);
  }
  return out;
}

export async function readStackAcresCapacity(
  profileId: string,
): Promise<Partial<Record<StackAcresStock, number>>> {
  const supabase = adminClient();
  if (!supabase) {
    const out: Partial<Record<StackAcresStock, number>> = {};
    for (const [key, slots] of memoryCapacity) {
      const [id, stock] = key.split(":");
      if (id === profileId) out[stock as StackAcresStock] = slots;
    }
    return out;
  }

  const { data, error } = await supabase
    .from("homestead_capacity")
    .select("stock, extra_slots")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your capacity: ${error.message}`);
  return stackAcresCapacityFromBatchRows((data ?? []) as { stock: string; extra_slots: number | string }[]);
}

/** Null when the ceiling would be broken; treat it like a lost race. */
export async function adjustStackAcresCapacity(
  profileId: string,
  stock: StackAcresStock,
  delta: number,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${stock}`;
    const current = memoryCapacity.get(key) ?? 0;
    const next = current + delta;
    if (next < 0 || next > 3) return null;
    memoryCapacity.set(key, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_capacity", {
    p_profile_id: profileId,
    p_stock: stock,
    p_delta: delta,
  });
  if (error) {
    if (error.code === "23514") return null;
    throw new Error(`Could not update your capacity: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

const memorySectors = farmMemory("Sectors", () => new Map<string, string>());

/** Not the whole answer to what a player may work: `unlockedSectors` also counts districts holding stock. */
export function stackAcresSectorsFromBatchRows(rows: { sector: string }[]): SectorId[] {
  return rows.map((row) => row.sector as SectorId);
}

export async function readStackAcresSectors(profileId: string): Promise<SectorId[]> {
  const supabase = adminClient();
  if (!supabase) {
    const out: SectorId[] = [];
    for (const key of memorySectors.keys()) {
      const [id, sector] = key.split(":");
      if (id === profileId) out.push(sector as SectorId);
    }
    return out;
  }

  const { data, error } = await supabase
    .from("homestead_sectors")
    .select("sector")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your land: ${error.message}`);
  return stackAcresSectorsFromBatchRows((data ?? []) as { sector: string }[]);
}

/** False when it was already cleared. The primary key is the guard, so there is no read-then-write to race. */
export async function recordStackAcresSectorCleared(
  profileId: string,
  sector: SectorId,
  clearedAt: Date,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${sector}`;
    if (memorySectors.has(key)) return false;
    memorySectors.set(key, clearedAt.toISOString());
    return true;
  }

  const { data, error } = await supabase
    .from("homestead_sectors")
    .upsert(
      { profile_id: profileId, sector, cleared_at: clearedAt.toISOString() },
      { onConflict: "profile_id,sector", ignoreDuplicates: true },
    )
    .select("sector");
  if (error) throw new Error(`Could not clear that land: ${error.message}`);
  // `ignoreDuplicates` returns no row on a conflict.
  return (data ?? []).length > 0;
}

const memoryCropFields = farmMemory("CropFields", () => new Set<string>());

export function stackAcresCropFieldsUnlockedFromBatchRow(row: unknown): boolean {
  return row !== null && row !== undefined;
}

export async function readStackAcresCropFieldsUnlocked(profileId: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) return memoryCropFields.has(profileId);

  const { data, error } = await supabase
    .from("homestead_crop_fields")
    .select("profile_id")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your Crop Fields: ${error.message}`);
  return stackAcresCropFieldsUnlockedFromBatchRow(data);
}

/** False when already unlocked. The primary key is the guard. */
export async function recordStackAcresCropFieldsUnlocked(
  profileId: string,
  unlockedAt: Date,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if (memoryCropFields.has(profileId)) return false;
    memoryCropFields.add(profileId);
    return true;
  }

  const { data, error } = await supabase
    .from("homestead_crop_fields")
    .upsert(
      { profile_id: profileId, unlocked_at: unlockedAt.toISOString() },
      { onConflict: "profile_id", ignoreDuplicates: true },
    )
    .select("profile_id");
  if (error) throw new Error(`Could not unlock the Crop Fields: ${error.message}`);
  // `ignoreDuplicates` returns no row on a conflict.
  return (data ?? []).length > 0;
}

const memoryGreenhouse = farmMemory("Greenhouse", () => new Map<string, GreenhouseSite>());

export function stackAcresGreenhouseFromBatchRow(row: unknown): GreenhouseSite | null {
  return greenhouseSiteFromRow(row);
}

export async function readStackAcresGreenhouse(profileId: string): Promise<GreenhouseSite | null> {
  const supabase = adminClient();
  if (!supabase) return memoryGreenhouse.get(profileId) ?? null;

  const { data, error } = await supabase
    .from("homestead_greenhouse")
    .select("tx, ty")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your Greenhouse: ${error.message}`);
  return stackAcresGreenhouseFromBatchRow(data);
}

export async function countGreenhouseStackAcresUnits(profileId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryUnits.values()].filter(
      (unit) => unit.profileId === profileId && unit.housedIn === "greenhouse",
    ).length;
  }

  const { count, error } = await supabase
    .from("homestead_units")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("housed_in", "greenhouse");
  if (error) throw new Error(`Could not count your Greenhouse: ${error.message}`);
  return count ?? 0;
}

/**
 * Debits the materials and inserts the row in one transaction: separate debits could leave one taken when the
 * other loses to a concurrent spend.
 */
export async function buildStackAcresGreenhouseRow(profileId: string, site: GreenhouseSite): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if (memoryGreenhouse.has(profileId)) return false;
    let flour = 0;
    let cloth = 0;
    for (const [key, quantity] of memoryInventory) {
      const [id, item] = key.split(":");
      if (id !== profileId) continue;
      if (item === "flour") flour = quantity;
      if (item === "cloth") cloth = quantity;
    }
    if (flour < GREENHOUSE_BUILD_COST.flour || cloth < GREENHOUSE_BUILD_COST.cloth) return false;
    memoryInventory.set(`${profileId}:flour`, flour - GREENHOUSE_BUILD_COST.flour);
    memoryInventory.set(`${profileId}:cloth`, cloth - GREENHOUSE_BUILD_COST.cloth);
    memoryGreenhouse.set(profileId, site);
    return true;
  }

  const { data, error } = await supabase.rpc("build_homestead_greenhouse", {
    p_profile_id: profileId,
    p_tx: site.tx,
    p_ty: site.ty,
  });
  if (error) {
    // 23514 here is the RPC's own "not enough materials".
    if (error.code === "23514") return false;
    throw new Error(`Could not build the Greenhouse: ${error.message}`);
  }
  return data === true;
}

/** Gold paid toward land upkeep, keyed `${profileId}:${YYYY-MM-DD}`. A running total: the day's bill can rise. */
const memoryUpkeep = farmMemory("Upkeep", () => new Map<string, number>());

/**
 * Advisory: a charge is decided atomically inside `raiseStackAcresUpkeep` or `takeStackAcresUpkeep`. The column is
 * still called `bushels` but holds Gold.
 */
export function stackAcresUpkeepFromBatchRow(row: { bushels: number | string } | null): number {
  return row ? Number(row.bushels) : 0;
}

export async function readStackAcresUpkeep(profileId: string, day: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryUpkeep.get(`${profileId}:${day}`) ?? 0;

  const { data, error } = await supabase
    .from("homestead_upkeep")
    .select("bushels")
    .eq("profile_id", profileId)
    .eq("day", day)
    .maybeSingle();
  if (error) throw new Error(`Could not read today's land fee: ${error.message}`);
  return stackAcresUpkeepFromBatchRow(data as { bushels: number | string } | null);
}

/**
 * Raises today's paid total to `target`, never adds, and says whether this call moved it. The bill can rise during
 * the day, so the caller settles the difference.
 */
export async function raiseStackAcresUpkeep(
  profileId: string,
  day: string,
  target: number,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${day}`;
    if ((memoryUpkeep.get(key) ?? 0) >= target) return false;
    memoryUpkeep.set(key, target);
    return true;
  }

  const { data, error } = await supabase.rpc("raise_homestead_upkeep", {
    p_profile_id: profileId,
    p_day: day,
    p_target: target,
  });
  if (error) throw new Error(`Could not settle today's land fee: ${error.message}`);
  return data === true;
}

/**
 * Takes up to `amount` toward today's fee of `fee`, atomically, and returns
 * what it took. Never more than the fee in total, however many sales or
 * opens land at once: each one adds to the paid total under a row lock,
 * where raising to a target read beforehand let overlapping payouts each
 * keep their own cut.
 */
export async function takeStackAcresUpkeep(
  profileId: string,
  day: string,
  fee: number,
  amount: number,
): Promise<number> {
  if (!Number.isInteger(fee) || !Number.isInteger(amount) || fee <= 0 || amount <= 0) return 0;
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${day}`;
    const paid = memoryUpkeep.get(key) ?? 0;
    const take = Math.min(amount, Math.max(0, fee - paid));
    if (take > 0) memoryUpkeep.set(key, paid + take);
    return take;
  }

  const { data, error } = await supabase.rpc("take_homestead_upkeep", {
    p_profile_id: profileId,
    p_day: day,
    p_fee: fee,
    p_amount: amount,
  });
  if (error) throw new Error(`Could not settle today's land fee: ${error.message}`);
  return Math.max(0, Number(data ?? 0));
}
