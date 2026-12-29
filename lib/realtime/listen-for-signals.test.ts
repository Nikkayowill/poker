import { afterEach, describe, expect, it, vi } from "vitest";
import { RealtimeChannel, createClient } from "@supabase/supabase-js";
import { listenForSignals } from "./listen-for-signals";

type StatusCallback = (status: string, error?: Error) => void;

function setup() {
  const opened: Array<{ isPrivate: boolean; ping: (payload: unknown) => void; status: StatusCallback }> = [];
  const supabase = {
    channel: vi.fn((_name: string, options: { config: { private: boolean } }) => {
      const entry = { isPrivate: options.config.private, ping: () => {}, status: () => {} } as (typeof opened)[number];
      opened.push(entry);
      const channel = {
        on: (_type: string, _filter: unknown, handler: (message: { payload: unknown }) => void) => {
          entry.ping = (payload) => handler({ payload });
          return channel;
        },
        subscribe: (callback: StatusCallback) => {
          entry.status = callback;
          return channel;
        },
      };
      return channel as unknown as RealtimeChannel;
    }),
    removeChannel: vi.fn(async () => "ok" as const),
  };
  const onSignal = vi.fn();
  const onStatus = vi.fn();
  const stop = listenForSignals({ supabase, channelName: "table:1", event: "PING", onSignal, onStatus });
  return { opened, supabase, onSignal, onStatus, stop };
}

const refusal = new Error("Unauthorized", { cause: { reason: "Unauthorized" } });

afterEach(() => vi.restoreAllMocks());

describe("listenForSignals", () => {
  it("listens on the private channel", () => {
    const { opened, onSignal, onStatus } = setup();
    expect(opened.map((entry) => entry.isPrivate)).toEqual([true]);
    opened[0].status("SUBSCRIBED");
    opened[0].ping({ v: 1 });
    expect(onStatus).toHaveBeenCalledWith("SUBSCRIBED");
    expect(onSignal).toHaveBeenCalledWith({ v: 1 });
  });

  it("stays on the private channel when the server refuses, and says so", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { opened, onStatus } = setup();
    opened[0].status("CHANNEL_ERROR", refusal);
    expect(opened).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(onStatus).toHaveBeenCalledWith("CHANNEL_ERROR");
  });

  it("stays quiet once stopped", () => {
    const { opened, supabase, onSignal, onStatus, stop } = setup();
    stop();
    opened[0].ping({});
    opened[0].status("CLOSED");
    expect(supabase.removeChannel).toHaveBeenCalledTimes(1);
    expect(onSignal).not.toHaveBeenCalled();
    expect(onStatus).not.toHaveBeenCalled();
  });
});

describe("the installed Supabase client", () => {
  it("posts to the private channel, as the reactions route does", async () => {
    const calls: string[] = [];
    const supabase = createClient("https://example.supabase.co", "sb_secret_test", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: async (url) => {
        calls.push(String(url));
        return new Response(null, { status: 202 });
      } },
    });
    const channel = new RealtimeChannel("realtime:table:1:reactions", { config: { private: true } }, supabase.realtime);
    await channel.httpSend("PING", { v: 1 });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("private=true");
    expect(decodeURIComponent(calls[0])).toContain("table:1:reactions");
  });
});
