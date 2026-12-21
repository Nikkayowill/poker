import "server-only";
import type { FarmerWardrobeState } from "@/lib/stackacres/wardrobe/types";
import { adminClient } from "./supabase-admin";

declare global {
  var __riverRoomFarmerWardrobe: Map<string, { state: unknown; revision: number }> | undefined;
}

/** Memory-mode wardrobes, keyed by profile id. Mirrors the column pair the database keeps. */
const memoryWardrobe = globalThis.__riverRoomFarmerWardrobe ?? new Map<string, { state: unknown; revision: number }>();
globalThis.__riverRoomFarmerWardrobe = memoryWardrobe;

/** A look and the revision it was saved at. `revision` starts at 1 and moves up by one per saved look. */
export interface FarmerWardrobeRecord {
  /** Raw `profiles.avatar_config.farmer`; undefined when the player has never saved a look. */
  raw: unknown;
  revision: number;
}

/**
 * The farmer's stored wardrobe, raw, plus its revision: `profiles.avatar_config.farmer` and
 * `profiles.farmer_look_rev`. The column was added for a layered avatar that never shipped and
 * nothing else reads it. The caller checks the raw look against the catalogue
 * (lib/stackacres/wardrobe/look.ts).
 */
export async function readFarmerWardrobe(profileId: string): Promise<FarmerWardrobeRecord> {
  const supabase = adminClient();
  if (!supabase) {
    const held = memoryWardrobe.get(profileId);
    return { raw: held?.state, revision: held?.revision ?? 1 };
  }
  const { data, error } = await supabase
    .from("profiles")
    .select("avatar_config, farmer_look_rev")
    .eq("id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read your look: ${error.message}`);
  const row = data as { avatar_config?: unknown; farmer_look_rev?: number | string } | null;
  const config = row?.avatar_config;
  return {
    raw: config && typeof config === "object" ? (config as Record<string, unknown>).farmer : undefined,
    revision: Number(row?.farmer_look_rev ?? 1),
  };
}

export type FarmerWardrobeWrite =
  | { ok: true; revision: number }
  | { ok: false; revision: number; state: unknown };

/**
 * Saves the farmer's wardrobe only if the player's copy is the current one. One database function
 * compares the revision, writes the look and bumps the revision in a single statement, so two tabs
 * holding the same revision cannot both win: the second gets `ok: false` with what is stored now.
 */
export async function writeFarmerWardrobe(
  profileId: string,
  state: FarmerWardrobeState,
  expectedRevision: number,
): Promise<FarmerWardrobeWrite> {
  const supabase = adminClient();
  if (!supabase) {
    const held = memoryWardrobe.get(profileId) ?? { state: undefined, revision: 1 };
    if (held.revision !== expectedRevision) return { ok: false, revision: held.revision, state: held.state };
    const next = { state, revision: held.revision + 1 };
    memoryWardrobe.set(profileId, next);
    return { ok: true, revision: next.revision };
  }
  const { data, error } = await supabase.rpc("save_farmer_wardrobe", {
    p_profile_id: profileId,
    p_expected_revision: expectedRevision,
    p_state: state,
  });
  if (error) throw new Error(`Could not save your look: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as { ok: boolean; revision: number | string; state: unknown } | undefined;
  if (!row) throw new Error("Could not save your look.");
  return row.ok
    ? { ok: true, revision: Number(row.revision) }
    : { ok: false, revision: Number(row.revision), state: row.state };
}
