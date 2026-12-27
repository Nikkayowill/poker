import "server-only";

import type { FishSpecies } from "@/lib/stackacres/fishing";
import { EMPTY_FISH_LOG, logCatch, parseFishLog, type FishLog } from "@/lib/stackacres/fish-log";
import { adminClient } from "./supabase-admin";

/**
 * What a farmer has landed (lib/stackacres/fish-log.ts), in `homestead_fish_log`. A catch is one atomic
 * statement in the database, so two landing together are both counted.
 */

declare global {
  var __riverRoomStackAcresFishLog: Map<string, FishLog> | undefined;
}

const memoryLogs = globalThis.__riverRoomStackAcresFishLog ?? new Map<string, FishLog>();
globalThis.__riverRoomStackAcresFishLog = memoryLogs;

export function __resetStackAcresFishLogForTest(): void {
  memoryLogs.clear();
}

export async function readStackAcresFishLog(profileId: string): Promise<FishLog> {
  const supabase = adminClient();
  if (!supabase) return memoryLogs.get(profileId) ?? EMPTY_FISH_LOG;
  const { data, error } = await supabase.from("homestead_fish_log").select("species, caught, best_mm").eq("profile_id", profileId);
  if (error) throw new Error(`Could not read your fish log: ${error.message}`);
  return parseFishLog((data ?? []) as { species: unknown; caught: unknown; best_mm: unknown }[]);
}

export async function recordStackAcresCatch(profileId: string, species: FishSpecies, length: number): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    memoryLogs.set(profileId, logCatch(memoryLogs.get(profileId) ?? EMPTY_FISH_LOG, species, length));
    return;
  }
  const { error } = await supabase.rpc("record_homestead_catch", { p_profile_id: profileId, p_species: species, p_length_mm: length });
  if (error) throw new Error(`Could not log your ${species}: ${error.message}`);
}
