import "server-only";
import { adminClient } from "./supabase-admin";

/**
 * A counter that goes up once per completed action. The client drops any response older than the one on screen, so
 * answers arriving out of order cannot undo newer state.
 */

declare global {
  var __riverRoomStackAcresRevisions: Map<string, number> | undefined;
}

const memoryRevisions = globalThis.__riverRoomStackAcresRevisions ?? new Map<string, number>();
globalThis.__riverRoomStackAcresRevisions = memoryRevisions;

export function __resetStackAcresRevisionsForTest(): void {
  memoryRevisions.clear();
}

export async function readStackAcresRevision(profileId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryRevisions.get(profileId) ?? 0;

  const { data, error } = await supabase
    .from("homestead_action_revisions")
    .select("rev")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the farm's revision: ${error.message}`);
  return (data as { rev: number } | null)?.rev ?? 0;
}

/** One atomic RPC: a read then a write would race itself. */
export async function bumpStackAcresRevision(profileId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    const next = (memoryRevisions.get(profileId) ?? 0) + 1;
    memoryRevisions.set(profileId, next);
    return next;
  }

  const { data, error } = await supabase.rpc("bump_homestead_action_revision", {
    p_profile_id: profileId,
  });
  if (error) throw new Error(`Could not bump the farm's revision: ${error.message}`);
  return data as number;
}
