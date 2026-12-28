import "server-only";
import { SAVE_GONE_REASON } from "@/lib/stackacres/save-visit";
import { currentStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { ArcadeRequestError } from "./arcade-request";
import { adminClient } from "./supabase-admin";

/**
 * Idempotency keys for the action route. A row's `version` stops a replay of a change to an existing unit, but not
 * of one that creates something and debits for it (`stock`, `expand-capacity`). The key is claimed, then completed
 * with the small result a replay must repeat, or released if the action refused. Every query is scoped by
 * profile_id: a key is never identity.
 */

type StackAcresIntent =
  | { kind: "fresh" }
  | { kind: "replay"; result: Record<string, unknown> | null }
  | { kind: "in-flight" };

interface StoredIntent {
  profileId: string;
  key: string;
  action: string;
  done: boolean;
  result: Record<string, unknown> | null;
  createdAt: number;
}

declare global {
  var __riverRoomStackAcresIntents: Map<string, StoredIntent> | undefined;
}

const memoryIntents = globalThis.__riverRoomStackAcresIntents ?? new Map<string, StoredIntent>();
globalThis.__riverRoomStackAcresIntents = memoryIntents;

export function __resetStackAcresIntentsForTest(): void {
  memoryIntents.clear();
}

const memoryKey = (profileId: string, key: string): string => `${profileId}:${key}`;

/** Long enough for a retry whose answer never arrived, short enough not to swallow a deliberate repeat days later. */
const STACKACRES_INTENT_TTL_MS = 10 * 60 * 1000;

/** Expired keys are cleared on a small share of claims, since nothing runs on a schedule here. */
const SWEEP_CHANCE = 0.02;
const SWEEP_LIMIT = 200;

async function sweepExpired(now: number): Promise<void> {
  const supabase = adminClient();
  const cutoff = new Date(now - STACKACRES_INTENT_TTL_MS).toISOString();
  if (!supabase) {
    for (const [id, intent] of memoryIntents) {
      if (now - intent.createdAt >= STACKACRES_INTENT_TTL_MS) memoryIntents.delete(id);
    }
    return;
  }

  const { data, error } = await supabase
    .from("homestead_action_keys")
    .select("profile_id, key")
    .lt("created_at", cutoff)
    .limit(SWEEP_LIMIT);
  // Tidying only: a key left behind is swept on a later pass, so a failure is logged and never thrown.
  if (error) {
    console.error("stackacres.intent_sweep_failed", { error: error.message });
    return;
  }
  if (!data || data.length === 0) return;
  for (const row of data as { profile_id: string; key: string }[]) {
    const { error: deleteError } = await supabase
      .from("homestead_action_keys")
      .delete()
      .eq("profile_id", row.profile_id)
      .eq("key", row.key)
      .lt("created_at", cutoff);
    if (deleteError) {
      console.error("stackacres.intent_sweep_failed", { error: deleteError.message });
      return;
    }
  }
}

/** The database claims the key under the same slot lock used by reset. */
export async function claimStackAcresIntent(
  profileId: string,
  key: string,
  action: string,
  now = Date.now(),
): Promise<StackAcresIntent> {
  const supabase = adminClient();
  if (Math.random() < SWEEP_CHANCE) {
    // Housekeeping only, and never worth failing a real request over.
    await sweepExpired(supabase ? Date.now() : now).catch((error) =>
      console.error("stackacres.intent_sweep_failed", { error }),
    );
  }

  if (!supabase) {
    const existing = memoryIntents.get(memoryKey(profileId, key));
    if (existing && now - existing.createdAt < STACKACRES_INTENT_TTL_MS) {
      return existing.done ? { kind: "replay", result: existing.result } : { kind: "in-flight" };
    }
    memoryIntents.set(memoryKey(profileId, key), {
      profileId,
      key,
      action,
      done: false,
      result: null,
      createdAt: now,
    });
    return { kind: "fresh" };
  }

  const { data, error } = await supabase.rpc("claim_stackacres_save_action", {
    p_farm: profileId,
    p_generation: currentStackAcresSaveSlot()?.generation,
    p_key: key,
    p_action: action,
  });
  if (error || !data) throw new Error("Could not claim farm action.");
  if (data.kind === "stale") throw new ArcadeRequestError("This save changed. Choose your farm again.", 409, { reason: SAVE_GONE_REASON });
  return data as StackAcresIntent;
}

/** Best-effort: the action has already landed. If this is lost, a duplicate would act twice. */
export async function completeStackAcresIntent(
  profileId: string,
  key: string,
  result: Record<string, unknown> | null,
): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    const existing = memoryIntents.get(memoryKey(profileId, key));
    if (existing) memoryIntents.set(memoryKey(profileId, key), { ...existing, done: true, result });
    return;
  }

  const { error } = await supabase
    .from("homestead_action_keys")
    .update({ done: true, result })
    .eq("profile_id", profileId)
    .eq("key", key);
  if (error) console.error("stackacres.intent_complete_failed", { profileId, key, error });
}

/** Called when the action refused or threw, so pressing again is a real attempt. */
export async function releaseStackAcresIntent(profileId: string, key: string): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    memoryIntents.delete(memoryKey(profileId, key));
    return;
  }

  const { error } = await supabase
    .from("homestead_action_keys")
    .delete()
    .eq("profile_id", profileId)
    .eq("key", key);
  if (error) console.error("stackacres.intent_release_failed", { profileId, key, error });
}
