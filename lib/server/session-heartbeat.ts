import "server-only";
import { adminClient } from "./supabase-admin";

/**
 * Keeps player_sessions.last_seen_at current: stale-table sweeps and matchmaking read it to tell whether anyone is
 * still here.
 */

/** How stale a token's heartbeat may get before the next sighting writes it. */
const HEARTBEAT_MS = 5 * 60 * 1000;

/** Backstop against a long-lived instance leaking tokens, not a working limit. */
const MAX_TRACKED = 10_000;

const lastWrittenAt = new Map<string, number>();

/** Asking marks the token, so two racing callers write once. */
export function dueForHeartbeat(token: string, nowMs: number): boolean {
  const previous = lastWrittenAt.get(token);
  if (previous !== undefined && nowMs - previous < HEARTBEAT_MS) return false;

  if (lastWrittenAt.size >= MAX_TRACKED) {
    for (const [key, written] of lastWrittenAt) {
      if (nowMs - written >= HEARTBEAT_MS) lastWrittenAt.delete(key);
    }
  }
  lastWrittenAt.set(token, nowMs);
  return true;
}

export function markHeartbeatWritten(token: string, nowMs: number): void {
  lastWrittenAt.set(token, nowMs);
}

/** Test seam. Module state would otherwise carry between cases. */
export function resetHeartbeatTracking(): void {
  lastWrittenAt.clear();
}

export async function touchSession(token: string, nowMs = Date.now()): Promise<void> {
  const supabase = adminClient();
  if (!supabase) return;
  if (!dueForHeartbeat(token, nowMs)) return;

  try {
    await supabase
      .from("player_sessions")
      .update({ last_seen_at: new Date(nowMs).toISOString() })
      .eq("token", token);
  } catch {
  }
}
