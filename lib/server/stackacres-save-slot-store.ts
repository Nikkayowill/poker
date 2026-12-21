import "server-only";
import { randomUUID } from "node:crypto";
import { adminClient } from "./supabase-admin";
import { STACKACRES_SAVE_SLOT_COUNT } from "./stackacres-save-slot-context";
import { readStackAcresRevision } from "./stackacres-revision-store";

export interface StackAcresSaveSlotSummary {
  slot: number;
  exists: boolean;
  name: string | null;
  lastPlayedAt: string | null;
  /** The farm's action revision when listed. A delete must quote it back (see deleteStackAcresSaveSlot). */
  farmRevision: number;
}

declare global {
  var __riverStackAcresSaveSlots: Map<string, { farmProfileId: string | null; name: string | null; lastPlayedAt: string | null }> | undefined;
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
      const found = memorySlots.get(key(ownerProfileId, slot));
      const farmProfileId = slot === 1 ? ownerProfileId : found?.farmProfileId ?? null;
      return {
        slot,
        exists: slot === 1 || Boolean(found?.farmProfileId),
        name: found?.name ?? null,
        lastPlayedAt: found?.lastPlayedAt ?? null,
        farmRevision: farmProfileId ? await readStackAcresRevision(farmProfileId) : 0,
      };
    }));
  }

  const { data, error } = await supabase.rpc("list_stackacres_save_slots_v2", {
    p_owner_profile_id: ownerProfileId,
  });
  if (error) throw new Error(`Could not load farm saves: ${error.message}`);
  const rows = (data ?? []) as Array<{
    slot_number: number;
    farm_profile_id: string | null;
    farm_name: string | null;
    last_played_at: string | null;
    farm_revision: number | string | null;
  }>;
  return Array.from({ length: STACKACRES_SAVE_SLOT_COUNT }, (_, index) => {
    const slot = index + 1;
    const row = rows.find((candidate) => Number(candidate.slot_number) === slot);
    return {
      slot,
      exists: Boolean(row?.farm_profile_id),
      name: row?.farm_name ?? null,
      lastPlayedAt: row?.last_played_at ?? null,
      farmRevision: Number(row?.farm_revision ?? 0),
    };
  });
}

/** Activating an empty slot creates its private farm profile exactly once. */
export async function activateStackAcresSaveSlot(ownerProfileId: string, slot: number, name?: string): Promise<string> {
  if (!Number.isInteger(slot) || slot < 1 || slot > STACKACRES_SAVE_SLOT_COUNT) {
    throw new RangeError("Invalid StackAcres save slot.");
  }
  const supabase = adminClient();
  if (!supabase) {
    const slotKey = key(ownerProfileId, slot);
    const existing = memorySlots.get(slotKey);
    const farmProfileId = slot === 1 ? ownerProfileId : existing?.farmProfileId ?? randomUUID();
    memorySlots.set(slotKey, { farmProfileId, name: existing?.name ?? name ?? null, lastPlayedAt: new Date().toISOString() });
    return farmProfileId;
  }

  const { data, error } = await supabase.rpc("activate_stackacres_save_slot", {
    p_owner_profile_id: ownerProfileId,
    p_slot_number: slot,
    p_farm_name: name ?? null,
  });
  if (error) throw new Error(`Could not open farm save: ${error.message}`);
  if (typeof data !== "string") throw new Error("Could not open farm save.");
  return data;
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
): Promise<StackAcresSlotDelete> {
  if (!Number.isInteger(slot) || slot < 1 || slot > STACKACRES_SAVE_SLOT_COUNT) {
    throw new RangeError("Invalid StackAcres save slot.");
  }
  const supabase = adminClient();
  if (!supabase) {
    throw new Error("Deleting a farm needs the database; the in-memory store cannot do it.");
  }
  const { data, error } = await supabase
    .rpc("reset_stackacres_save_slot_if_unchanged", {
      p_owner_profile_id: ownerProfileId,
      p_slot_number: slot,
      p_expected_farm_revision: expectedFarmRevision,
    })
    .single();
  if (error) throw new Error(`Could not delete farm save: ${error.message}`);
  const row = data as { ok: boolean; farm_revision: number | string; was_reset: boolean };
  return row.ok ? { ok: true, deleted: row.was_reset } : { ok: false, farmRevision: Number(row.farm_revision) };
}
