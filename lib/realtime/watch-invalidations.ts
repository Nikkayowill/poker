import type { RealtimeChannel } from "@supabase/supabase-js";

export interface InvalidationClient {
  channel(name: string): RealtimeChannel;
  removeChannel(channel: RealtimeChannel): unknown;
}

export interface WatchInvalidationsOptions {
  supabase: InvalidationClient;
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

  const channel = supabase
    .channel(channelName)
    .on("broadcast", { event }, () => {
      if (!document.hidden) refreshLatest();
    })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") refreshLatest();
    });

  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("online", refreshLatest);
    void supabase.removeChannel(channel);
  };
}
