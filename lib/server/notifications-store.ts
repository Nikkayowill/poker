import "server-only";
import { randomUUID } from "crypto";
import type { NotificationKind, NotificationPayloadMap, NotificationsPayload, StoredNotification } from "@/lib/notifications/types";
import { sendPushToProfile } from "./push-service";
import { adminClient } from "./supabase-admin";

export type { NotificationKind, NotificationPayloadMap, NotificationsPayload, StoredNotification };

const NOTIFICATIONS_PAGE_SIZE = 30;

interface MemoryRow {
  profileId: string;
  notification: StoredNotification;
}

declare global {
  var __riverRoomNotifications: Map<string, MemoryRow> | undefined;
}

const memoryNotifications = globalThis.__riverRoomNotifications ?? new Map<string, MemoryRow>();
globalThis.__riverRoomNotifications = memoryNotifications;

export function __resetNotificationsMemory(): void {
  memoryNotifications.clear();
}

const INBOX_URL = "/?notifications=1";

/** One line of push copy per kind, or null for a kind that shouldn't push (none today, but keeps the door open). */
function pushPayloadFor<K extends NotificationKind>(
  kind: K,
  payload: NotificationPayloadMap[K],
): { title: string; body: string; url: string } | null {
  switch (kind) {
    case "friend_request_received": {
      const p = payload as NotificationPayloadMap["friend_request_received"];
      return { title: "New friend request", body: `${p.fromDisplayName} wants to be friends.`, url: INBOX_URL };
    }
    case "friend_request_accepted": {
      const p = payload as NotificationPayloadMap["friend_request_accepted"];
      return { title: "Friend added", body: `${p.fromDisplayName} is now your friend.`, url: INBOX_URL };
    }
    case "achievement_unlocked": {
      const p = payload as NotificationPayloadMap["achievement_unlocked"];
      return { title: "Achievement unlocked", body: `${p.title} (+${p.rewardGold.toLocaleString()} Gold)`, url: INBOX_URL };
    }
    case "mission_completed": {
      const p = payload as NotificationPayloadMap["mission_completed"];
      return { title: "Mission complete", body: `${p.title} (+${p.rewardGold.toLocaleString()} Gold)`, url: INBOX_URL };
    }
    default:
      return null;
  }
}

export async function createNotification<K extends NotificationKind>(
  profileId: string,
  kind: K,
  payload: NotificationPayloadMap[K],
  now: Date = new Date(),
): Promise<void> {
  try {
    const supabase = adminClient();
    if (!supabase) {
      const id = randomUUID();
      const notification = { id, kind, payload, createdAt: now.toISOString(), readAt: null } as StoredNotification;
      memoryNotifications.set(id, { profileId, notification });
    } else {
      const { error } = await supabase
        .from("notifications")
        .insert({ profile_id: profileId, kind, payload });
      if (error) throw new Error(`Could not create notification: ${error.message}`);
    }

    const push = pushPayloadFor(kind, payload);
    if (push) await sendPushToProfile(profileId, push);
  } catch (error) {
    console.error("notifications.create_failed", { profileId, kind, error });
  }
}

export async function listNotifications(profileId: string): Promise<NotificationsPayload> {
  const supabase = adminClient();
  if (!supabase) {
    const rows = [...memoryNotifications.values()]
      .filter((row) => row.profileId === profileId)
      .sort((a, b) => b.notification.createdAt.localeCompare(a.notification.createdAt))
      .slice(0, NOTIFICATIONS_PAGE_SIZE);
    return {
      notifications: rows.map((row) => row.notification),
      unreadCount: [...memoryNotifications.values()].filter((row) => row.profileId === profileId && !row.notification.readAt).length,
    };
  }

  const [listResult, unreadResult] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, kind, payload, created_at, read_at")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false })
      .limit(NOTIFICATIONS_PAGE_SIZE),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", profileId)
      .is("read_at", null),
  ]);
  if (listResult.error) throw new Error(`Could not load your notifications: ${listResult.error.message}`);
  if (unreadResult.error) throw new Error(`Could not load your notifications: ${unreadResult.error.message}`);

  return {
    notifications: (listResult.data ?? []).map((row) => ({
      id: String(row.id),
      kind: row.kind as NotificationKind,
      payload: row.payload as NotificationPayloadMap[NotificationKind],
      createdAt: String(row.created_at),
      readAt: row.read_at ? String(row.read_at) : null,
    } as StoredNotification)),
    unreadCount: unreadResult.count ?? 0,
  };
}

export async function markAllNotificationsRead(profileId: string): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    const now = new Date().toISOString();
    for (const row of memoryNotifications.values()) {
      if (row.profileId === profileId && !row.notification.readAt) {
        row.notification = { ...row.notification, readAt: now };
      }
    }
    return;
  }

  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .is("read_at", null);
  if (error) throw new Error(`Could not update your notifications: ${error.message}`);
}
