import type { SupabaseClient } from "@supabase/supabase-js";
import { listenForSignals } from "./listen-for-signals";

interface WatchInvalidationsOptions {
  supabase: Pick<SupabaseClient, "channel" | "removeChannel">;
  channelName: string;
  event: string;
  refresh: () => Promise<unknown>;
}

export function watchInvalidations({ supabase, channelName, event, refresh }: WatchInvalidationsOptions): () => void {
  let stopped = false;
  let running = false;
  let queued = false;

  const refreshLatest = () => {
    if (stopped) return;
    if (running) {
      queued = true;
      return;
    }
    running = true;
    queued = false;
    void refresh().finally(() => {
      running = false;
      if (queued) refreshLatest();
    });
  };

  const onVisibility = () => {
    if (!document.hidden) refreshLatest();
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("online", refreshLatest);

  const stopListening = listenForSignals({
    supabase,
    channelName,
    event,
    onSignal: () => {
      if (!document.hidden) refreshLatest();
    },
    onStatus: (status) => {
      if (status === "SUBSCRIBED") refreshLatest();
    },
  });

  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("online", refreshLatest);
    stopListening();
  };
}
