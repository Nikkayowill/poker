import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { NetTransport } from "./transport";

const EVENT = "m";
const JOIN_TIMEOUT_MS = 8000;

export function roomChannelName(code: string, topic: string): string {
  return `stackdead:${code}:${topic}`;
}

/**
 * A room's topics as public Supabase Realtime broadcast channels. Public because a guest has no account: the
 * room code is what keeps strangers out, and nothing sent here is worth reading anyway (positions and zombies).
 */
export function realtimeTransport(supabase: Pick<SupabaseClient, "channel" | "removeChannel">, code: string): NetTransport {
  const channels = new Map<string, RealtimeChannel>();
  const handlers = new Map<string, Set<(message: unknown) => void>>();
  const links = new Set<(up: boolean) => void>();
  let live = 0;
  let closed = false;

  function joinOne(topic: string): Promise<void> {
    if (channels.has(topic)) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      let first = true;
      // A channel that never came up is dropped, so a second try starts clean instead of finding it half open.
      const giveUp = () => {
        const stale = channels.get(topic);
        channels.delete(topic);
        if (stale) void supabase.removeChannel(stale);
      };
      const timer = setTimeout(() => {
        if (first) {
          first = false;
          giveUp();
          reject(new Error(`Could not reach the room (${topic})`));
        }
      }, JOIN_TIMEOUT_MS);
      const channel = supabase
        .channel(roomChannelName(code, topic), { config: { broadcast: { self: false, ack: false } } })
        .on("broadcast", { event: EVENT }, ({ payload }) => {
          for (const handler of handlers.get(topic) ?? []) handler(payload);
        })
        .subscribe((status) => {
          if (closed) return;
          if (status === "SUBSCRIBED") {
            live += 1;
            if (first) {
              first = false;
              clearTimeout(timer);
              resolve();
            } else if (live === channels.size) {
              for (const link of links) link(true);
            }
            return;
          }
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            live = Math.max(0, live - 1);
            if (first) {
              first = false;
              clearTimeout(timer);
              giveUp();
              reject(new Error(`Could not join the room (${status})`));
            } else {
              for (const link of links) link(false);
            }
          }
        });
      channels.set(topic, channel);
    });
  }

  return {
    async join(topics) {
      await Promise.all(topics.map(joinOne));
    },
    send(topic, message) {
      const channel = channels.get(topic);
      if (!channel || closed) return;
      void channel.send({ type: "broadcast", event: EVENT, payload: message });
    },
    on(topic, handler) {
      const set = handlers.get(topic) ?? new Set();
      set.add(handler);
      handlers.set(topic, set);
      return () => set.delete(handler);
    },
    onLink(handler) {
      links.add(handler);
      return () => links.delete(handler);
    },
    close() {
      if (closed) return;
      closed = true;
      for (const channel of channels.values()) void supabase.removeChannel(channel);
      channels.clear();
    },
  };
}
