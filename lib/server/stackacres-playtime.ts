import "server-only";
import { adminClient } from "./supabase-admin";
import { addMemoryPlaytime } from "./profile-store";

/**
 * Counts time on the farm for the refund rule: a refund is for the first 14
 * days and under 2 hours played. The browser only pings; the seconds are
 * worked out here from the gap since the last ping, so a client cannot claim
 * play time it did not have.
 *
 * A gap longer than MAX_GAP_SECONDS means the farm was closed in between, so
 * that ping starts a new stretch and adds nothing. The farm pings every 60
 * seconds, which leaves room for a slow request. Each visit loses up to a
 * minute at its tail, so this reads a little low rather than high.
 */
export const MAX_GAP_SECONDS = 150;

/** Returns the player's total play seconds, or null when the token has no farm access. */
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
