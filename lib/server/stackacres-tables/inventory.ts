import "server-only";

/**
 * Goods in the barn (`homestead_processing_inventory`).
 */

import { farmMemory } from "../stackacres-memory";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { isMachineItem, type MachineItemId, type MachineProcessedItem } from "@/lib/stackacres/machine-items";
import { adminClient } from "../supabase-admin";

export const memoryInventory = farmMemory("Inventory", () => new Map<string, number>());

/**
 * Lives in `homestead_processing_inventory`. `homestead_inventory` and its `adjust_homestead_inventory` RPC are a
 * dead table's: do not reuse them.
 */

export function stackAcresInventoryFromBatchRows(
  rows: { item: string; quantity: number | string }[],
): StackAcresInventory {
  const out: StackAcresInventory = {};
  for (const row of rows) {
    if (isMachineItem(row.item)) out[row.item] = Number(row.quantity);
  }
  return out;
}

export async function readStackAcresInventory(profileId: string): Promise<StackAcresInventory> {
  const supabase = adminClient();
  if (!supabase) {
    const out: StackAcresInventory = {};
    for (const [key, quantity] of memoryInventory) {
      const [id, item] = key.split(":");
      if (id === profileId && isMachineItem(item)) out[item] = quantity;
    }
    return out;
  }

  const { data, error } = await supabase
    .from("homestead_processing_inventory")
    .select("item, quantity")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your stores: ${error.message}`);
  return stackAcresInventoryFromBatchRows((data ?? []) as { item: string; quantity: number | string }[]);
}

/** Null when it would go below zero. */
export async function adjustStackAcresInventory(
  profileId: string,
  item: MachineItemId,
  delta: number,
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${item}`;
    const current = memoryInventory.get(key) ?? 0;
    const next = current + delta;
    if (next < 0) return null;
    memoryInventory.set(key, next);
    return next;
  }

  const { data, error } = await supabase.rpc("adjust_homestead_processing_inventory", {
    p_profile_id: profileId,
    p_item: item,
    p_delta: delta,
  });
  if (error) {
    // A check violation on a spend is a refusal. On a credit it means the table does not know this item: a broken
    // setup, so it throws.
    if (error.code === "23514" && delta < 0) return null;
    throw new Error(`Could not update your stores: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

/** An instant recipe in one transaction. A debit then a credit would lose the input if the refund failed. */
export async function processStackAcresRecipe(
  profileId: string,
  input: { item: MachineItemId; quantity: number },
  output: { item: MachineProcessedItem; quantity: number },
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    const inputKey = `${profileId}:${input.item}`;
    const held = memoryInventory.get(inputKey) ?? 0;
    if (held < input.quantity) return null;
    const outputKey = `${profileId}:${output.item}`;
    const total = (memoryInventory.get(outputKey) ?? 0) + output.quantity;
    memoryInventory.set(inputKey, held - input.quantity);
    memoryInventory.set(outputKey, total);
    return total;
  }

  const { data, error } = await supabase.rpc("process_homestead_recipe", {
    p_profile_id: profileId,
    p_input_item: input.item,
    p_input_quantity: input.quantity,
    p_output_item: output.item,
    p_output_quantity: output.quantity,
  });
  if (error) {
    // SA001: an input was short. The RPC raised, so nothing was debited.
    if (error.code === NOT_ENOUGH_INPUT) return null;
    throw new Error(`Could not run that recipe: ${error.message}`);
  }
  return data === null ? null : Number(data);
}

const NOT_ENOUGH_INPUT = "SA001";

/** The same for several inputs: a short one rolls the whole batch back. */
export async function processStackAcresRecipeMulti(
  profileId: string,
  inputs: readonly { item: MachineItemId; quantity: number }[],
  output: { item: MachineProcessedItem; quantity: number },
): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) {
    for (const input of inputs) {
      const held = memoryInventory.get(`${profileId}:${input.item}`) ?? 0;
      if (held < input.quantity) return null;
    }
    for (const input of inputs) {
      const key = `${profileId}:${input.item}`;
      memoryInventory.set(key, (memoryInventory.get(key) ?? 0) - input.quantity);
    }
    const outputKey = `${profileId}:${output.item}`;
    const total = (memoryInventory.get(outputKey) ?? 0) + output.quantity;
    memoryInventory.set(outputKey, total);
    return total;
  }

  const { data, error } = await supabase.rpc("process_homestead_recipe_multi", {
    p_profile_id: profileId,
    p_inputs: inputs.map((input) => ({ item: input.item, quantity: input.quantity })),
    p_output_item: output.item,
    p_output_quantity: output.quantity,
  });
  if (error) {
    // SA001 is "an input was short" (a real 23514 check violation must still throw).
    if (error.code === NOT_ENOUGH_INPUT) return null;
    throw new Error(`Could not run that recipe: ${error.message}`);
  }
  return data === null ? null : Number(data);
}
