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
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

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

  it("falls back to the open channel when the server refuses, without reporting a dropped connection", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { opened, supabase, onSignal, onStatus } = setup();
    opened[0].status("CHANNEL_ERROR", refusal);
    opened[0].status("CLOSED");
    await flush();
    expect(supabase.removeChannel).toHaveBeenCalledTimes(1);
    expect(opened.map((entry) => entry.isPrivate)).toEqual([true, false]);
    expect(onStatus).not.toHaveBeenCalled();

    opened[1].ping({ v: 2 });
    expect(onSignal).toHaveBeenCalledWith({ v: 2 });
    opened[1].status("CHANNEL_ERROR", refusal);
    await flush();
    expect(opened).toHaveLength(2);
    expect(onStatus).toHaveBeenCalledWith("CHANNEL_ERROR");
  });

  it("stays private through a dropped connection", async () => {
    const { opened, onStatus } = setup();
    opened[0].status("CHANNEL_ERROR", new Error("socket closed"));
    opened[0].status("TIMED_OUT");
    await flush();
    expect(opened).toHaveLength(1);
    expect(onStatus).toHaveBeenCalledTimes(2);
  });

  it("stays quiet once stopped, even mid-fallback", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { opened, onSignal, onStatus, stop } = setup();
    opened[0].status("CHANNEL_ERROR", refusal);
    stop();
    await flush();
    opened[0].ping({});
    opened[0].status("CLOSED");
    expect(opened).toHaveLength(1);
    expect(onSignal).not.toHaveBeenCalled();
    expect(onStatus).not.toHaveBeenCalled();
  });
});

describe("the installed Supabase client", () => {
  it("reports a refused join with the server's reason as the cause, which the fallback relies on", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const joins: boolean[] = [];
    class FakeSocket {
      readyState = 0;
      onopen: (() => void) | null = null;
      onmessage: ((event: { data: string }) => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        setTimeout(() => {
          this.readyState = 1;
          this.onopen?.();
        }, 0);
      }
      send(raw: string) {
        const [joinRef, ref, topic, event, payload] = JSON.parse(raw);
        const isPrivate = payload?.config?.private;
        if (event === "phx_join") joins.push(isPrivate);
        const refused = event === "phx_join" && isPrivate;
        const reply = refused
          ? { status: "error", response: { reason: "Unauthorized: You do not have permissions" } }
          : { status: "ok", response: {} };
        setTimeout(() => this.onmessage?.({ data: JSON.stringify([joinRef, ref, topic, "phx_reply", reply]) }), 0);
      }
      close() {
        this.readyState = 3;
        this.onclose?.();
      }
    }
    const supabase = createClient("https://example.supabase.co", "sb_publishable_test", {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { transport: FakeSocket as never },
    });
    const statuses: string[] = [];
    const stop = listenForSignals({
      supabase,
      channelName: "table:1",
      event: "PING",
      onSignal: () => {},
      onStatus: (status) => statuses.push(status),
    });
    await vi.waitFor(() => expect(statuses).toEqual(["SUBSCRIBED"]));
    expect(joins).toEqual([true, false]);
    stop();
    await supabase.realtime.disconnect();
  });

  it("posts to the private channel when asked, as the reactions route does", async () => {
    const calls: string[] = [];
    const supabase = createClient("https://example.supabase.co", "sb_secret_test", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: async (url) => {
        calls.push(String(url));
        return new Response(null, { status: 202 });
      } },
    });
    for (const isPrivate of [true, false]) {
      const channel = new RealtimeChannel("realtime:table:1:reactions", { config: { private: isPrivate } }, supabase.realtime);
      await channel.httpSend("PING", { v: 1 });
    }
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("private=true");
    expect(calls[1]).not.toContain("private=true");
    for (const url of calls) expect(decodeURIComponent(url)).toContain("table:1:reactions");
  });
});
