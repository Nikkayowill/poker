"use client";

/** When the farm is read again without the player asking: on coming back online, on returning to the tab, and when another device changes the save. Lifted out of the farm screen as it was. */

import { type Dispatch, type SetStateAction, useEffect } from "react";
import { browserSupabase } from "@/lib/supabase/browser-client";
import { type RealtimeChannel } from "@supabase/supabase-js";
import { FARM_CHANGED, farmChannelName, farmSignalIsAhead, parseFarmChanged } from "@/lib/stackacres/farm-channel";
import { type PlayerProfile } from "@/lib/profile/types";
import type { RefObject } from "react";

const OFFLINE_RETRY_MS = 5000;

interface UseFarmRefreshInput {
  setOffline: Dispatch<SetStateAction<boolean>>;
  refresh: () => Promise<void>;
  offline: boolean;
  profile: PlayerProfile | null;
  hasStarted: boolean;
  revisionRef: RefObject<number>;
}

export function useFarmRefresh({
  setOffline,
  refresh,
  offline,
  profile,
  hasStarted,
  revisionRef,
}: UseFarmRefreshInput) {
  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => {
      setOffline(false);
      void refresh();
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [refresh, setOffline]);

  // The browser only says "online" after a real drop. One failed read of the farm needs asking again.
  useEffect(() => {
    if (!offline) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine) void refresh();
    }, OFFLINE_RETRY_MS);
    return () => window.clearInterval(timer);
  }, [offline, refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const farmProfileId = profile?.id ?? null;
  useEffect(() => {
    const supabase = browserSupabase();
    if (!supabase || !farmProfileId || !hasStarted) return;
    let disposed = false;
    let dropped = false;
    let timer: number | null = null;
    const channel: RealtimeChannel = supabase
      .channel(farmChannelName(farmProfileId))
      .on("broadcast", { event: FARM_CHANGED }, (message) => {
        const event = parseFarmChanged(message.payload);
        if (!event || !farmSignalIsAhead(event, revisionRef.current)) return;
        if (timer !== null) window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          timer = null;
          if (!disposed && farmSignalIsAhead(event, revisionRef.current)) void refresh();
        }, 500);
      })
      .subscribe((status) => {
        if (disposed) return;
        if (status === "SUBSCRIBED") {
          if (dropped) void refresh();
          dropped = false;
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          dropped = true;
        }
      });
    return () => {
      disposed = true;
      if (timer !== null) window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [farmProfileId, hasStarted, refresh, revisionRef]);

  return {  };
}
