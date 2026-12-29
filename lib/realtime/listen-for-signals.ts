import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

type SignalClient = Pick<SupabaseClient, "channel" | "removeChannel">;
type Status = Parameters<NonNullable<Parameters<RealtimeChannel["subscribe"]>[0]>>[0];

interface ListenOptions {
  supabase: SignalClient;
  channelName: string;
  event: string;
  onSignal: (payload: unknown) => void;
  onStatus?: (status: Status) => void;
}

/** True when the server answered the join with a refusal, rather than the connection dropping. */
function refusedByServer(error: Error | undefined): boolean {
  const cause = error?.cause as { reason?: unknown } | null | undefined;
  return typeof cause?.reason === "string";
}

/**
 * Listens on the private channel, where only our server can send. If the server refuses the join, it listens on the
 * open channel of the same name, which carries the same signals, so a permissions mistake can't stop live updates.
 * Returns the function that stops listening.
 */
export function listenForSignals({ supabase, channelName, event, onSignal, onStatus }: ListenOptions): () => void {
  let stopped = false;
  let current: RealtimeChannel | null = null;

  const open = (isPrivate: boolean) => {
    let joined = false;
    let abandoned = false;
    const channel = supabase.channel(channelName, { config: { private: isPrivate } });
    current = channel;
    channel
      .on("broadcast", { event }, (message) => {
        if (!stopped && !abandoned) onSignal(message.payload);
      })
      .subscribe((status, error) => {
        if (stopped || abandoned) return;
        if (status === "SUBSCRIBED") joined = true;
        if (isPrivate && !joined && status === "CHANNEL_ERROR" && refusedByServer(error)) {
          abandoned = true;
          current = null;
          console.warn("Listening on the open channel: the private one refused", channelName, error?.message);
          // The client hands back the old channel for a name until it is gone, so wait for that first.
          void Promise.resolve(supabase.removeChannel(channel)).finally(() => {
            if (!stopped) open(false);
          });
          return;
        }
        onStatus?.(status);
      });
  };
  open(true);

  return () => {
    stopped = true;
    if (current) void supabase.removeChannel(current);
    current = null;
  };
}
