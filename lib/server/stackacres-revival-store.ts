import "server-only";
import { heldMemory } from "./stackacres-memory";
import type { InstitutionId } from "@/lib/stackacres/institutions";
import { FRESH_REVIVAL, REVIVAL_MAX_STAGE, revivalFromRows, type RevivalStages } from "@/lib/stackacres/revival";
import { adminClient } from "./supabase-admin";

const memoryRepairedAt = heldMemory("RevivalAt", () => new Map<string, Partial<Record<InstitutionId, string>>>());
const memoryRevival = heldMemory("Revival", () => new Map<string, Record<InstitutionId, number>>());

export async function readStackAcresRevival(profileId: string): Promise<RevivalStages> {
  const supabase = adminClient();
  if (!supabase) return { ...(memoryRevival.get(profileId) ?? FRESH_REVIVAL) };
  const { data, error } = await supabase.from("homestead_revival").select("institution, stage").eq("profile_id", profileId);
  if (error) throw new Error(`Could not read Town Revival: ${error.message}`);
  return revivalFromRows(((data ?? []) as { institution: string; stage: number | string }[]).map((row) => ({ institution: row.institution, stage: Number(row.stage) })));
}

/** The stages, and when each was last moved. The table has kept that time from the start, so no farm is without it. */
export async function readStackAcresRevivalTimes(profileId: string): Promise<{ stages: RevivalStages; repairedAt: Partial<Record<InstitutionId, string>> }> {
  const supabase = adminClient();
  if (!supabase) return { stages: { ...(memoryRevival.get(profileId) ?? FRESH_REVIVAL) }, repairedAt: { ...memoryRepairedAt.get(profileId) } };
  const { data, error } = await supabase.from("homestead_revival").select("institution, stage, updated_at").eq("profile_id", profileId);
  if (error) throw new Error(`Could not read Town Revival: ${error.message}`);
  const rows = (data ?? []) as { institution: string; stage: number | string; updated_at: string | null }[];
  const repairedAt: Partial<Record<InstitutionId, string>> = {};
  for (const row of rows) if (row.updated_at) repairedAt[row.institution as InstitutionId] = row.updated_at;
  return { stages: revivalFromRows(rows.map((row) => ({ institution: row.institution, stage: Number(row.stage) }))), repairedAt };
}

/** Null when it was no longer at `expected`: another request repaired it first, and the caller refunds. */
export async function advanceStackAcresRevival(profileId: string, institution: InstitutionId, expected: number): Promise<number | null> {
  if (expected < 0 || expected >= REVIVAL_MAX_STAGE) return null;
  const supabase = adminClient();
  if (!supabase) {
    const stages = { ...(memoryRevival.get(profileId) ?? FRESH_REVIVAL) };
    if (stages[institution] !== expected) return null;
    stages[institution] = expected + 1;
    memoryRevival.set(profileId, stages);
    memoryRepairedAt.set(profileId, { ...memoryRepairedAt.get(profileId), [institution]: new Date().toISOString() });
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
