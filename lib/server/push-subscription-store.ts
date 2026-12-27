import "server-only";
import { randomUUID } from "crypto";
import { adminClient } from "./supabase-admin";

export interface StoredPushSubscription {
  id: string;
  profileId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: string;
  lastNotifiedAt: string | null;
}

interface WebPushKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

declare global {
  var __riverRoomPushSubscriptions: Map<string, StoredPushSubscription> | undefined;
}

const memorySubscriptions = globalThis.__riverRoomPushSubscriptions ?? new Map<string, StoredPushSubscription>();
globalThis.__riverRoomPushSubscriptions = memorySubscriptions;

/** Test seam only: the memory branch is process-global. */
export function __resetPushSubscriptionsForTest(): void {
  memorySubscriptions.clear();
}

const SUBSCRIPTION_COLUMNS = "id, profile_id, endpoint, p256dh, auth, user_agent, created_at, last_notified_at";

interface SubscriptionRow {
  id: string;
  profile_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
  last_notified_at: string | null;
}

function fromRow(row: SubscriptionRow): StoredPushSubscription {
  return {
    id: String(row.id),
    profileId: String(row.profile_id),
    endpoint: String(row.endpoint),
    p256dh: String(row.p256dh),
    auth: String(row.auth),
    userAgent: row.user_agent,
    createdAt: String(row.created_at),
    lastNotifiedAt: row.last_notified_at,
  };
}

export const MAX_PUSH_SUBSCRIPTIONS_PER_PROFILE = 10;

export async function savePushSubscription(
  profileId: string,
  keys: WebPushKeys,
  userAgent: string | null,
): Promise<void> {
  const client = adminClient();
  if (!client) {
    const existing = [...memorySubscriptions.values()].find((row) => row.endpoint === keys.endpoint);
    // One id for both the map key and the row, or a resubscribe would add a duplicate.
    const id = existing?.id ?? randomUUID();
    memorySubscriptions.set(id, {
      id,
      profileId,
      endpoint: keys.endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      lastNotifiedAt: existing?.lastNotifiedAt ?? null,
    });
    const excess = [...memorySubscriptions.values()]
      .filter((row) => row.profileId === profileId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(MAX_PUSH_SUBSCRIPTIONS_PER_PROFILE);
    for (const row of excess) memorySubscriptions.delete(row.id);
    return;
  }
  const { error } = await client
    .from("push_subscriptions")
    .upsert(
      {
        profile_id: profileId,
        endpoint: keys.endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: userAgent,
      },
      { onConflict: "endpoint" },
    );
  if (error) throw new Error(error.message);

  const { data: excess, error: excessError } = await client
    .from("push_subscriptions")
    .select("id")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false })
    .range(MAX_PUSH_SUBSCRIPTIONS_PER_PROFILE, MAX_PUSH_SUBSCRIPTIONS_PER_PROFILE + 100);
  if (excessError) throw new Error(excessError.message);
  if (excess && excess.length > 0) {
    const { error: pruneError } = await client
      .from("push_subscriptions")
      .delete()
      .in("id", excess.map((row) => String(row.id)));
    if (pruneError) throw new Error(pruneError.message);
  }
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  const client = adminClient();
  if (!client) {
    const existing = [...memorySubscriptions.entries()].find(([, row]) => row.endpoint === endpoint);
    if (existing) memorySubscriptions.delete(existing[0]);
    return;
  }
  const { error } = await client.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) throw new Error(error.message);
}

export async function pushSubscriptionsForProfile(profileId: string): Promise<StoredPushSubscription[]> {
  const client = adminClient();
  if (!client) {
    return [...memorySubscriptions.values()].filter((row) => row.profileId === profileId);
  }
  const { data, error } = await client
    .from("push_subscriptions")
    .select(SUBSCRIPTION_COLUMNS)
    .eq("profile_id", profileId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => fromRow(row as SubscriptionRow));
}

export async function pushSubscriptionsForInactivePlayers(utcDayStart: Date): Promise<StoredPushSubscription[]> {
  const client = adminClient();
  if (!client) return [...memorySubscriptions.values()];
  const { data, error } = await client
    .from("push_subscriptions")
    .select(`${SUBSCRIPTION_COLUMNS}, profiles!inner(user_id, last_daily_claim_at)`)
    .not("profiles.user_id", "is", null)
    .or(`last_daily_claim_at.is.null,last_daily_claim_at.lt.${utcDayStart.toISOString()}`, { foreignTable: "profiles" });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => fromRow(row as SubscriptionRow));
}

export async function markPushSubscriptionNotified(id: string, when: Date): Promise<void> {
  const client = adminClient();
  if (!client) {
    const existing = memorySubscriptions.get(id);
    if (existing) memorySubscriptions.set(id, { ...existing, lastNotifiedAt: when.toISOString() });
    return;
  }
  const { error } = await client
    .from("push_subscriptions")
    .update({ last_notified_at: when.toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}
