"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { NOTIFICATION_CREATED, notificationChannelName } from "./notification-channel";
import type { StoredNotification } from "./types";
import { browserSupabase } from "@/lib/supabase/browser-client";
import { refreshHub, subscribeHub } from "@/lib/hub/hub-poller";

interface NotificationsState {
  notifications: StoredNotification[];
  unreadCount: number;
  justArrived: StoredNotification[];
  clearArrived: () => void;
  markAllRead: () => Promise<void>;
}

interface Snapshot {
  notifications: StoredNotification[];
  unreadCount: number;
}

const EMPTY: Snapshot = { notifications: [], unreadCount: 0 };

interface Feed {
  profileId: string | null | undefined;
  refs: number;
  changed: Set<() => void>;
  arrived: Set<(rows: StoredNotification[]) => void>;
  snapshot: Snapshot;
  stop: () => void;
}

let shared: Feed | null = null;

function createFeed(profileId: string | null | undefined): Feed {
  let stopped = false;
  let seenIds: Set<string> | null = null;

  const feed: Feed = {
    profileId,
    refs: 0,
    changed: new Set(),
    arrived: new Set(),
    snapshot: EMPTY,
    stop: () => {},
  };

  const unsubscribe = subscribeHub(["notifications"], (payload) => {
    const next = payload.notifications;
    if (!next || stopped) return;

    const fresh = seenIds ? next.notifications.filter((row) => !seenIds!.has(row.id)) : [];
    seenIds = new Set(next.notifications.map((row) => row.id));

    feed.snapshot = { notifications: next.notifications, unreadCount: next.unreadCount };
    for (const listener of [...feed.changed]) listener();
    if (fresh.length > 0) for (const listener of [...feed.arrived]) listener(fresh);
  });

  const supabase = browserSupabase();
  let channel: RealtimeChannel | null = null;
  if (supabase && profileId) {
    channel = supabase
      .channel(notificationChannelName(profileId))
      .on("broadcast", { event: NOTIFICATION_CREATED }, () => {
        if (!document.hidden) void refreshHub(["notifications"]);
      })
      .subscribe();
  }

  feed.stop = () => {
    if (stopped) return;
    stopped = true;
    unsubscribe();
    if (channel && supabase) void supabase.removeChannel(channel);
  };

  return feed;
}

function acquire(profileId: string | null | undefined): Feed {
  if (shared && shared.profileId !== profileId) {
    shared.stop();
    shared = null;
  }
  if (!shared) shared = createFeed(profileId);
  shared.refs += 1;
  return shared;
}

function release(feed: Feed): void {
  feed.refs -= 1;
  if (feed.refs > 0) return;
  feed.stop();
  if (shared === feed) shared = null;
}

export function useNotifications(profileId: string | null | undefined): NotificationsState {
  const [justArrived, setJustArrived] = useState<StoredNotification[]>([]);

  const clearArrived = useCallback(() => setJustArrived([]), []);

  const subscribe = useCallback((onChange: () => void) => {
    const feed = acquire(profileId);
    feed.changed.add(onChange);
    return () => {
      feed.changed.delete(onChange);
      release(feed);
    };
  }, [profileId]);

  const getSnapshot = useCallback(
    () => (shared && shared.profileId === profileId ? shared.snapshot : EMPTY),
    [profileId],
  );

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);

  useEffect(() => {
    const feed = acquire(profileId);
    const onArrived = (rows: StoredNotification[]) => {
      setJustArrived((current) => [...current, ...rows]);
    };
    feed.arrived.add(onArrived);

    return () => {
      feed.arrived.delete(onArrived);
      release(feed);
    };
  }, [profileId]);

  const markAllRead = useCallback(async () => {
    try {
      await fetch("/api/notifications/read-all", { method: "POST" });
    } catch {
    }
    await refreshHub(["notifications"]);
  }, []);

  return {
    notifications: snapshot.notifications,
    unreadCount: snapshot.unreadCount,
    justArrived,
    clearArrived,
    markAllRead,
  };
}
