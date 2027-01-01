import "server-only";

/**
 * The farmer's energy.
 */

import { farmMemory } from "../stackacres-memory";
import type { FoodItem, StackAcresEnergyAnchor } from "@/lib/stackacres/energy";
import { adminClient } from "../supabase-admin";
import { memoryInventory } from "./inventory";
import { memoryEquipment, memoryLunch } from "../stackacres-equipment-store";
import { lunchRecipe, LUNCH_CAPACITY, type LunchAction } from "@/lib/stackacres/lunch";

export const memoryEnergy = farmMemory("Energy", () => new Map<string, StoredStackAcresEnergy>());

/** Version 0 means no row yet. */
export interface StoredStackAcresEnergy extends StackAcresEnergyAnchor {
  version: number;
}

export function stackAcresEnergyFromBatchRow(
  row: { level: number | string; updated_at: string; version: number | string } | null,
): StoredStackAcresEnergy | null {
  if (!row) return null;
  return { level: Number(row.level), updatedAt: String(row.updated_at), version: Number(row.version) };
}

export async function readStackAcresEnergy(profileId: string): Promise<StoredStackAcresEnergy | null> {
  const supabase = adminClient();
  if (!supabase) return memoryEnergy.get(profileId) ?? null;

  const { data, error } = await supabase
    .from("homestead_energy")
    .select("level, updated_at, version")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your energy: ${error.message}`);
  return stackAcresEnergyFromBatchRow(
    data as { level: number | string; updated_at: string; version: number | string } | null,
  );
}

/** False when another write got there first; re-read and try again. */
export async function writeStackAcresEnergy(
  profileId: string,
  expectedVersion: number,
  next: StackAcresEnergyAnchor,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryEnergy.get(profileId);
    if ((current?.version ?? 0) !== expectedVersion) return false;
    memoryEnergy.set(profileId, { ...next, version: expectedVersion + 1 });
    return true;
  }

  if (expectedVersion === 0) {
    const { data, error } = await supabase
      .from("homestead_energy")
      .upsert(
        { profile_id: profileId, level: next.level, updated_at: next.updatedAt, version: 1 },
        { onConflict: "profile_id", ignoreDuplicates: true },
      )
      .select("version");
    if (error) throw new Error(`Could not update your energy: ${error.message}`);
    return Array.isArray(data) && data.length > 0;
  }

  const { data, error } = await supabase
    .from("homestead_energy")
    .update({ level: next.level, updated_at: next.updatedAt, version: expectedVersion + 1 })
    .eq("profile_id", profileId)
    .eq("version", expectedVersion)
    .select("version")
    .maybeSingle();
  if (error) throw new Error(`Could not update your energy: ${error.message}`);
  return data !== null;
}

type EatStackAcresFoodResult = "eaten" | "no-food" | "stale";

/** "stale": the energy row moved since it was read, and the food debit rolled back with it. */
export async function eatStackAcresFood(
  profileId: string,
  item: FoodItem,
  expectedVersion: number,
  next: StackAcresEnergyAnchor,
): Promise<EatStackAcresFoodResult> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${item}`;
    const held = memoryInventory.get(key) ?? 0;
    if (held < 1) return "no-food";
    if ((memoryEnergy.get(profileId)?.version ?? 0) !== expectedVersion) return "stale";
    memoryInventory.set(key, held - 1);
    memoryEnergy.set(profileId, { ...next, version: expectedVersion + 1 });
    return "eaten";
  }

  const { data, error } = await supabase.rpc("eat_homestead_food", {
    p_profile_id: profileId,
    p_item: item,
    p_expected_version: expectedVersion,
    p_level: next.level,
    p_updated_at: next.updatedAt,
  });
  if (error) {
    if (error.code === "40001") return "stale";
    throw new Error(`Could not eat that: ${error.message}`);
  }
  return data === "eaten" ? "eaten" : "no-food";
}

/** A packed serving leaves the barn, so selling or cooking cannot use it a second time. */
export async function changeLunch(
  profileId: string,
  action: LunchAction,
  expectedVersion: number,
  next: StackAcresEnergyAnchor | null,
): Promise<"ok" | "no-bag" | "full" | "missing" | "stale"> {
  const supabase = adminClient();
  const { meal, input } = lunchRecipe(action);
  const sandwich = action.action === "grill" && meal === "meat_sandwich";
  const fromBag = action.action === "eat-lunch";
  if (!supabase) {
    const lunch = memoryLunch.get(profileId) ?? [];
    if ((fromBag || !next) && !memoryEquipment.get(profileId)?.has("lunch_bag")) return "no-bag";
    if (!next && lunch.length >= LUNCH_CAPACITY) return "full";
    const key = `${profileId}:${input}`;
    const breadKey = `${profileId}:bread`;
    const bread = memoryInventory.get(breadKey) ?? 0;
    if (sandwich && bread < 1) return "missing";
    const held = memoryInventory.get(key) ?? 0;
    const index = lunch.indexOf(meal);
    if (fromBag ? index < 0 : held < 1) return "missing";
    if (next && (memoryEnergy.get(profileId)?.version ?? 0) !== expectedVersion) return "stale";
    if (sandwich) memoryInventory.set(breadKey, bread - 1);
    if (fromBag) memoryLunch.set(profileId, lunch.filter((_, i) => i !== index));
    else memoryInventory.set(key, held - 1);
    if (!next) memoryLunch.set(profileId, [...lunch, meal]);
    else memoryEnergy.set(profileId, { ...next, version: expectedVersion + 1 });
    return "ok";
  }

  const { data, error } = await supabase.rpc(sandwich ? "make_homestead_sandwich" : "change_homestead_lunch", {
    p_profile_id: profileId,
    p_input: input,
    p_meal: meal,
    p_expected_version: expectedVersion,
    p_level: next?.level ?? null,
    p_updated_at: next?.updatedAt ?? null,
  });
  if (error?.code === "40001") return "stale";
  if (error) throw new Error(`Could not prepare lunch: ${error.message}`);
  return data;
}
