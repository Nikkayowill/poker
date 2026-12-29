import "server-only";

/**
 * Feed in the barn and water in the can.
 */

import { farmMemory } from "../stackacres-memory";
import { adminClient } from "../supabase-admin";
import { WATER_CAPACITY } from "@/lib/stackacres/water-can";

const memoryFeed = farmMemory("Feed", () => new Map<string, number>());

/** Watering can levels. A missing entry is a full can, same as a missing row. */
const memoryWater = farmMemory("Water", () => new Map<string, number>());

export function stackAcresFeedFromBatchRow(row: { servings: number | string } | null): number {
  return row ? Number(row.servings) : 0;
}

export async function readStackAcresFeed(profileId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryFeed.get(profileId) ?? 0;

  const { data, error } = await supabase
    .from("homestead_feed")
    .select("servings")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your feed store: ${error.message}`);
  return stackAcresFeedFromBatchRow(data as { servings: number | string } | null);
}

/** Null when it would go below zero. */
export async function adjustStackAcresFeed(profileId: string, delta: number): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryFeed.get(profileId) ?? 0;
    const next = current + delta;
    if (next < 0) return null;
    memoryFeed.set(profileId, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_feed", {
    p_profile_id: profileId,
    p_delta: delta,
  });
  if (error) {
    if (error.code === "23514") return null;
    throw new Error(`Could not update your feed store: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

export function stackAcresWaterFromBatchRow(row: { level: number | string } | null, capacity = WATER_CAPACITY): number {
  return row ? Math.min(capacity, Number(row.level)) : capacity;
}

export async function readStackAcresWater(profileId: string, capacity = WATER_CAPACITY): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return Math.min(capacity, memoryWater.get(profileId) ?? capacity);

  const { data, error } = await supabase
    .from("homestead_water")
    .select("level")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your watering can: ${error.message}`);
  return stackAcresWaterFromBatchRow(data as { level: number | string } | null, capacity);
}

/** Never past full; null when it would go below zero. */
export async function adjustStackAcresWater(
  profileId: string,
  delta: number,
  capacity = WATER_CAPACITY,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const next = (memoryWater.get(profileId) ?? capacity) + delta;
    if (next < 0) return null;
    const level = Math.min(capacity, next);
    memoryWater.set(profileId, level);
    return level;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_water", {
    p_profile_id: profileId,
    p_delta: delta,
    p_capacity: capacity,
  });
  if (error) {
    if (error.code === "23514") return null;
    throw new Error(`Could not update your watering can: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

export async function fillStackAcresWater(profileId: string, capacity = WATER_CAPACITY): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    memoryWater.set(profileId, capacity);
    return capacity;
  }

  const { data, error } = await supabase.rpc("fill_homestead_water", {
    p_profile_id: profileId,
    p_capacity: capacity,
  });
  if (error) throw new Error(`Could not fill your watering can: ${error.message}`);
  return Number(data);
}
