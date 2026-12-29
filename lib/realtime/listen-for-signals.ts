import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

type Status = Parameters<NonNullable<Parameters<RealtimeChannel["subscribe"]>[0]>>[0];

interface ListenOptions {
  supabase: Pick<SupabaseClient, "channel" | "removeChannel">;
  channelName: string;
  event: string;
  onSignal: (payload: unknown) => void;
  onStatus?: (status: Status) => void;
}

/** Listens on a private channel, where only our server can send. Returns the function that stops listening. */
export function listenForSignals({ supabase, channelName, event, onSignal, onStatus }: ListenOptions): () => void {
  let stopped = false;
  const channel = supabase
    .channel(channelName, { config: { private: true } })
    .on("broadcast", { event }, (message) => {
      if (!stopped) onSignal(message.payload);
    })
    .subscribe((status, error) => {
      if (stopped) return;
      if (error) console.warn("Live updates are not connected", channelName, error.message);
      onStatus?.(status);
    });

  return () => {
    stopped = true;
    void supabase.removeChannel(channel);
  };
}
