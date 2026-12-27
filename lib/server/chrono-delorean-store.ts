import "server-only";
import { adminClient } from "./supabase-admin";

const memoryOffsets = new Map<string, number>();

export async function readChronoDeloreanOffsetMs(profileId: string): Promise<number> {
  const supabase = adminClient();
  if (!supabase) return memoryOffsets.get(profileId) ?? 0;

  const { data, error } = await supabase
    .from("chrono_delorean_offsets")
    .select("offset_ms")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the Chrono-DeLorean offset: ${error.message}`);
  return data ? Number(data.offset_ms) : 0;
}

export async function writeChronoDeloreanOffsetMs(
  profileId: string,
  offsetMs: number,
): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    memoryOffsets.set(profileId, offsetMs);
    return offsetMs;
  }

  const { data, error } = await supabase.rpc("set_chrono_delorean_offset", {
    p_profile_id: profileId,
    p_offset_ms: offsetMs,
  });
  if (error) throw new Error(`Could not set the Chrono-DeLorean offset: ${error.message}`);
  return Number(data);
}

/** One atomic RPC, so two advances at once both count. */
export async function advanceChronoDeloreanOffsetMs(
  profileId: string,
  deltaMs: number,
): Promise<number> {
  const supabase = adminClient();
  if (!supabase) {
    const next = (memoryOffsets.get(profileId) ?? 0) + deltaMs;
    memoryOffsets.set(profileId, next);
    return next;
  }

  const { data, error } = await supabase.rpc("advance_chrono_delorean_offset", {
    p_profile_id: profileId,
    p_delta_ms: deltaMs,
  });
  if (error) throw new Error(`Could not advance the Chrono-DeLorean offset: ${error.message}`);
  return Number(data);
}
