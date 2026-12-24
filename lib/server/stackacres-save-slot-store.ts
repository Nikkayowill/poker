import "server-only";
import { randomUUID } from "node:crypto";
import { adminClient } from "./supabase-admin";
import { STACKACRES_SAVE_SLOT_COUNT } from "./stackacres-save-slot-context";
import { readStackAcresRevision } from "./stackacres-revision-store";

export interface StackAcresSaveSlotSummary {
  slot: number;
  generation: string;
  exists: boolean;
  name: string | null;
  lastPlayedAt: string | null;
  /** The farm's action revision when listed. A delete must quote it back (see deleteStackAcresSaveSlot). */
  farmRevision: number;
}

declare global {
  var __riverStackAcresSaveSlots: Map<string, { generation: string; farmProfileId: string | null; name: string | null; lastPlayedAt: string | null }> | undefined;
}

const memorySlots = globalThis.__riverStackAcresSaveSlots ?? new Map();
globalThis.__riverStackAcresSaveSlots = memorySlots;

function key(ownerProfileId: string, slot: number): string {
  return `${ownerProfileId}:${slot}`;
}

export async function listStackAcresSaveSlots(ownerProfileId: string): Promise<StackAcresSaveSlotSummary[]> {
  const supabase = adminClient();
  if (!supabase) {
    return Promise.all(Array.from({ length: STACKACRES_SAVE_SLOT_COUNT }, async (_, index) => {
      const slot = index + 1;
      const id = key(ownerProfileId, slot);
      const found = memorySlots.get(id) ?? {
        generation: randomUUID(), farmProfileId: slot === 1 ? ownerProfileId : null, name: null, lastPlayedAt: null,
      };
      memorySlots.set(id, found);
      const { farmProfileId } = found;
      return {
        slot,
        generation: found.generation,
        exists: Boolean(farmProfileId),
        name: found.name,
        lastPlayedAt: found.lastPlayedAt,
        farmRevision: farmProfileId ? await readStackAcresRevision(farmProfileId) : 0,
      };
    }));
  }

  const { data, error } = await supabase.rpc("list_stackacres_save_slots_v3", {
    p_owner_profile_id: ownerProfileId,
  });
  if (error) throw new Error(`Could not load farm saves: ${error.message}`);
  const rows = (data ?? []) as Array<{
    slot_number: number;
    generation: string;
    farm_profile_id: string | null;
    farm_name: string | null;
    last_played_at: string | null;
    farm_revision: number | string | null;
    farm_cleared?: boolean | null;
  }>;
  return rows.map((row) => ({
    slot: Number(row.slot_number),
    generation: row.generation,
    exists: Boolean(row.farm_profile_id) && !row.farm_cleared,
    name: row.farm_name,
    lastPlayedAt: row.last_played_at,
    farmRevision: Number(row.farm_revision ?? 0),
  }));
}

/** Activating an empty slot creates its private farm profile exactly once. */
export async function activateStackAcresSaveSlot(ownerProfileId: string, slot: number, generation: string, name?: string): Promise<string | null> {
  if (!Number.isInteger(slot) || slot < 1 || slot > STACKACRES_SAVE_SLOT_COUNT) {
    throw new RangeError("Invalid StackAcres save slot.");
  }
  const supabase = adminClient();
  if (!supabase) {
    const slotKey = key(ownerProfileId, slot);
    const existing = memorySlots.get(slotKey);
    if (existing?.generation !== generation || Boolean(existing.farmProfileId) === Boolean(name)) return null;
    const farmProfileId = existing.farmProfileId ?? randomUUID();
    memorySlots.set(slotKey, { generation, farmProfileId, name: existing.name ?? name ?? null, lastPlayedAt: new Date().toISOString() });
    return farmProfileId;
  }

  const { data, error } = await supabase.rpc("open_stackacres_save", {
    p_generation: generation,
    p_owner_profile_id: ownerProfileId,
    p_slot_number: slot,
    p_farm_name: name ?? null,
  });
  if (error) throw new Error(`Could not open farm save: ${error.message}`);
  if (data === null) return null;
  if (typeof data !== "string") throw new Error("Could not open farm save.");
  return data;
}

/**
 * The farm profile a slot already has, or null when the slot is empty. A plain read: playing a save never writes
 * to it. Only picking a save on the title screen (`activateStackAcresSaveSlot`) creates the farm.
 */
export async function readStackAcresSaveSlotFarm(ownerProfileId: string, slot: number, generation: string): Promise<string | null> {
  if (!Number.isInteger(slot) || slot < 1 || slot > STACKACRES_SAVE_SLOT_COUNT) {
    throw new RangeError("Invalid StackAcres save slot.");
  }
  const supabase = adminClient();
  if (!supabase) {
    // Direct memory-mode fixtures may start on the original farm before opening the menu.
    if (!generation && slot === 1) return ownerProfileId;
    const row = memorySlots.get(key(ownerProfileId, slot));
    return row?.generation === generation ? row.farmProfileId : null;
  }
  if (!generation) return null;

  const { data, error } = await supabase
    .from("stackacres_save_slots")
    .select("farm_profile_id")
    .eq("owner_profile_id", ownerProfileId)
    .eq("slot_number", slot)
    .eq("generation", generation)
    .eq("farm_cleared", false)
    .maybeSingle();
  if (error) throw new Error(`Could not load farm save: ${error.message}`);
  const farmProfileId = (data as { farm_profile_id: string | null } | null)?.farm_profile_id;
  return typeof farmProfileId === "string" ? farmProfileId : null;
}

/** How long one server keeps a save's "last played" before writing it again. */
export const SAVE_SLOT_TOUCH_MS = 5 * 60_000;

declare global {
  var __riverStackAcresSaveSlotTouches: Map<string, number> | undefined;
}

const lastTouched = globalThis.__riverStackAcresSaveSlotTouches ?? new Map<string, number>();
globalThis.__riverStackAcresSaveSlotTouches = lastTouched;

/**
 * Moves a save's "last played" up while it is being played. Called from the farm's once-a-minute playtime ping,
 * and written at most once per SAVE_SLOT_TOUCH_MS per server. True means a live slot was touched, false
 * means this generation has no farm, and null means the touch was throttled.
 */
export async function touchStackAcresSaveSlot(ownerProfileId: string, slot: number, generation: string, now = Date.now()): Promise<boolean | null> {
  if (!Number.isInteger(slot) || slot < 1 || slot > STACKACRES_SAVE_SLOT_COUNT) return false;
  const slotKey = key(ownerProfileId, slot);
  // Per generation, so a replacement farm is not held back by the one it replaced.
  const touchKey = `${slotKey}:${generation}`;
  const last = lastTouched.get(touchKey);
  if (last !== undefined && now - last < SAVE_SLOT_TOUCH_MS) return null;
  lastTouched.set(touchKey, now);
  const at = new Date(now).toISOString();
  const supabase = adminClient();
  if (!supabase) {
    const found = memorySlots.get(slotKey);
    if (found?.generation !== generation || !found.farmProfileId) return false;
    memorySlots.set(slotKey, { ...found, lastPlayedAt: at });
    return true;
  }
  // Only a save that has a farm. An empty slot stays empty.
  const { data, error } = await supabase
    .from("stackacres_save_slots")
    .update({ last_played_at: at })
    .eq("owner_profile_id", ownerProfileId)
    .eq("slot_number", slot)
    .eq("generation", generation)
    .eq("farm_cleared", false)
    .not("farm_profile_id", "is", null)
    .select("generation");
  if (error) {
    lastTouched.delete(touchKey);
    throw new Error(`Could not mark the farm save played: ${error.message}`);
  }
  return Array.isArray(data) && data.length > 0;
}

export type StackAcresSlotDelete =
  | { ok: true; deleted: boolean }
  | { ok: false; farmRevision: number };

/**
 * Wipes one farm so the slot starts over. Slot 1 keeps the player's profile and Gold.
 * `expectedFarmRevision` is what the player's list showed. If the farm has moved since (another tab
 * or device played it), nothing is deleted and the current revision comes back, so a stale screen
 * can never wipe progress the player has not seen.
 */
export async function deleteStackAcresSaveSlot(
  ownerProfileId: string,
  slot: number,
  expectedFarmRevision: number,
  generation: string,
): Promise<StackAcresSlotDelete> {
  if (!Number.isInteger(slot) || slot < 1 || slot > STACKACRES_SAVE_SLOT_COUNT) {
    throw new RangeError("Invalid StackAcres save slot.");
  }
  const supabase = adminClient();
  if (!supabase) {
    throw new Error("Deleting a farm needs the database; the in-memory store cannot do it.");
  }
  const { data, error } = await supabase
    .rpc("delete_stackacres_save", {
      p_generation: generation,
      p_owner_profile_id: ownerProfileId,
      p_slot_number: slot,
      p_expected_farm_revision: expectedFarmRevision,
    })
    .single();
  if (error) throw new Error(`Could not delete farm save: ${error.message}`);
  const row = data as { ok: boolean; farm_revision: number | string; was_reset: boolean };
  return row.ok ? { ok: true, deleted: row.was_reset } : { ok: false, farmRevision: Number(row.farm_revision) };
}
