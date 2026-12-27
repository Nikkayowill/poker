import "server-only";
import { adminClient } from "./supabase-admin";
import { addMemoryPlaytime } from "./profile-store";

/**
 * Play time for the refund rule. The browser only pings; the seconds come from the gap since the last ping, so a
 * client cannot claim time. A longer gap than this means the farm was closed, and adds nothing.
 */
export const MAX_GAP_SECONDS = 150;

export async function recordStackAcresPlaytime(token: string, now = Date.now()): Promise<number | null> {
  const supabase = adminClient();
  if (!supabase) return addMemoryPlaytime(token, now, MAX_GAP_SECONDS);
  const { data, error } = await supabase.rpc("add_stackacres_playtime", {
    p_session_token: token,
    p_max_gap_seconds: MAX_GAP_SECONDS,
  });
  if (error) throw new Error(`Could not record StackAcres play time: ${error.message}`);
  return typeof data === "number" ? data : null;
}
