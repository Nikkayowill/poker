import { describe, expect, it, vi } from "vitest";
import { createGuest } from "./client";
import { createHost } from "./host";
import { NO_INPUT } from "../sim";
import { createMemoryHub } from "./memory-transport";
import { signedTransport } from "./signed-transport";

/** Long enough for anything that is going to arrive. For a message that must arrive, wait on it with vi.waitFor instead. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

/** Two devices on one topic, with everything the second one hears. */
async function pair() {
  const hub = createMemoryHub();
  const ann = signedTransport(hub.connect(), "ROOM1");
  const bo = signedTransport(hub.connect(), "ROOM1");
  await Promise.all([ann.join(["main", "in:1"]), bo.join(["main", "in:1"])]);
  const heard: { message: unknown; from: string }[] = [];
  for (const topic of ["main", "in:1"]) bo.on(topic, (message, from) => heard.push({ message, from }));
  const outsider = hub.connect();
  return { hub, ann, bo, heard, outsider };
}

describe("signed messages", () => {
  it("arrive in order, with the sender's id", async () => {
    const { ann, heard } = await pair();
    for (let n = 0; n < 20; n += 1) ann.send("main", { n });
    await vi.waitFor(() => expect(heard).toHaveLength(20));
    expect(heard).toEqual(Array.from({ length: 20 }, (_, n) => ({ message: { n }, from: ann.id })));
  });

  it("are dropped when altered, replayed, moved to another topic or posing as someone else", async () => {
    const { hub, ann, heard, outsider } = await pair();
    ann.send("main", { hello: 1 });
    await vi.waitFor(() => expect(heard).toHaveLength(1));
    const real = hub.log[0].message as { key: string; n: number; body: string; sig: string };
    outsider.send("main", real);
    outsider.send("in:1", real);
    outsider.send("main", { ...real, n: real.n + 1 });
    outsider.send("main", { ...real, n: real.n + 1, body: '{"hello":2}' });
    outsider.send("main", { ...real, n: real.n + 1, key: "not a key" });
    outsider.send("main", { hello: 1 });
    outsider.send("main", null);
    await settle();
    expect(heard).toHaveLength(1);
    // None of that stops the real sender from being heard.
    ann.send("main", { hello: 3 });
    await vi.waitFor(() => expect(heard).toHaveLength(2));
  });

  it("are dropped in a different room", async () => {
    const { hub, ann } = await pair();
    const other = signedTransport(hub.connect(), "ROOM2");
    await other.join(["main"]);
    const handler = vi.fn();
    other.on("main", handler);
    ann.send("main", { hello: 1 });
    await settle();
    expect(handler).not.toHaveBeenCalled();
  });

  it("still go out when the sender closes straight after", async () => {
    const { ann, heard } = await pair();
    ann.send("main", "goodbye");
    ann.close();
    await vi.waitFor(() => expect(heard.map((entry) => entry.message)).toEqual(["goodbye"]));
  });

  it("does not join a room it already left", async () => {
    const wire = createMemoryHub().connect();
    const join = vi.spyOn(wire, "join");
    const early = signedTransport(wire, "ROOM1");
    const joining = early.join(["main"]);
    early.close();
    await expect(joining).rejects.toThrow();
    expect(join).not.toHaveBeenCalled();
  });

  it("carry a whole party: join, start, play and goodbye", async () => {
    const hub = createMemoryHub();
    const host = createHost({ transport: signedTransport(hub.connect(), "ROOM1") });
    await host.open();
    const guest = createGuest({ transport: signedTransport(hub.connect(), "ROOM1"), name: "Bo" });
    await guest.join();
    await vi.waitFor(() => expect(guest.roster.map((entry) => entry.name)).toEqual(["Host", "Bo"]));

    const state = host.start();
    const before = state.players[1].pos.x;
    await settle();
    for (let i = 0; i < 6; i += 1) {
      guest.setInput({ ...NO_INPUT, move: { x: 1, y: 0 } });
      await settle();
      host.advance(0.1);
    }
    await settle();
    expect(guest.status).toBe("playing");
    expect(state.players[1].pos.x).toBeGreaterThan(before);
    expect(guest.state?.time).toBeGreaterThan(0);

    host.close();
    await vi.waitFor(() => expect(guest.closeReason).toBe("host-left"));
  });
});
