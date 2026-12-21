import "server-only";
import type { InstitutionId } from "@/lib/stackacres/institutions";
import { FRESH_REVIVAL, REVIVAL_MAX_STAGE, revivalFromRows, type RevivalStages } from "@/lib/stackacres/revival";
import { adminClient } from "./supabase-admin";

/**
 * Town Revival stages (lib/stackacres/revival.ts), one row per farmer per institution in `homestead_revival`.
 * No row means stage 0. Memory mode keeps the same shape for tests and keyless dev.
 */

declare global {
  var __riverRoomStackAcresRevival: Map<string, Record<InstitutionId, number>> | undefined;
}

const memoryRevival = globalThis.__riverRoomStackAcresRevival ?? new Map<string, Record<InstitutionId, number>>();
globalThis.__riverRoomStackAcresRevival = memoryRevival;

export async function readStackAcresRevival(profileId: string): Promise<RevivalStages> {
  const supabase = adminClient();
  if (!supabase) return { ...(memoryRevival.get(profileId) ?? FRESH_REVIVAL) };
  const { data, error } = await supabase.from("homestead_revival").select("institution, stage").eq("profile_id", profileId);
  if (error) throw new Error(`Could not read Town Revival: ${error.message}`);
  return revivalFromRows(((data ?? []) as { institution: string; stage: number | string }[]).map((row) => ({ institution: row.institution, stage: Number(row.stage) })));
}

/**
 * Moves `institution` from `expected` to `expected + 1`. Returns the new stage, or null when it was no longer at
 * `expected` (another request repaired it first), which the caller answers with a refund.
 */
export async function advanceStackAcresRevival(profileId: string, institution: InstitutionId, expected: number): Promise<number | null> {
  if (expected < 0 || expected >= REVIVAL_MAX_STAGE) return null;
  const supabase = adminClient();
  if (!supabase) {
    const stages = { ...(memoryRevival.get(profileId) ?? FRESH_REVIVAL) };
    if (stages[institution] !== expected) return null;
    stages[institution] = expected + 1;
    memoryRevival.set(profileId, stages);
    return stages[institution];
  }
  const { data, error } = await supabase.rpc("advance_homestead_revival", {
    p_profile_id: profileId,
    p_institution: institution,
    p_expected: expected,
  });
  if (error) throw new Error(`Could not repair: ${error.message}`);
  return data === null || data === undefined ? null : Number(data);
}
