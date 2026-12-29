import { describe, expect, it } from "vitest";
import { ARENA } from "../farm";
import { createState, NO_INPUT, step, STEP_SECONDS, wallsWithDoors } from "../sim";
import { TOWN_ARENA } from "../town";
import type { PlayerInput, SimState } from "../types";
import { createGuest, type GuestSession } from "./client";
import { createHost, type HostSession } from "./host";
import type { NetTransport } from "./transport";
import { createMemoryHub } from "./memory-transport";
import { GUEST_SILENCE_MS, HOST_LOADING_MS, HOST_SILENCE_MS, inputTopic, MAIN_TOPIC, parseGuestMessage, parseHostMessage, parseInputMessage, sanitizeInput } from "./protocol";
import { inviteUrl, makeRoomCode, parseRoomCode, roomCodeFromSearch } from "./room";
import { ENEMIES } from "../content";
import { encodeEvents, encodeSnapshot, snapshotDecoder } from "./snapshot";

function counter(seed = 1): () => number {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 2 ** 32;
  };
}

interface Room {
  hub: ReturnType<typeof createMemoryHub>;
  clock: { ms: number };
  host: HostSession;
  guests: GuestSession[];
  hostLink: NetTransport;
  /** Each guest's own connection, so a test can cut it. */
  links: NetTransport[];
}

async function room(guestCount: number): Promise<Room> {
  const hub = createMemoryHub();
  const clock = { ms: 1000 };
  const now = () => clock.ms;
  const hostLink = hub.connect();
  const host = createHost({ transport: hostLink, now, random: counter(7) });
  await host.open();
  const guests: GuestSession[] = [];
  const links: NetTransport[] = [];
  for (let i = 0; i < guestCount; i += 1) {
    const link = hub.connect();
    links.push(link);
    const guest = createGuest({ transport: link, name: `Guest ${i + 1}`, now });
    await guest.join();
    guests.push(guest);
  }
  return { hub, clock, host, guests, hostLink, links };
}

/** Plays `seconds` of game: every frame the host and each guest read their input, and time moves on. */
type Held = PlayerInput | null | ((frame: number) => PlayerInput);

function play(r: Room, seconds: number, inputs: Held[] = []): void {
  const frames = Math.round(seconds * 60);
  for (let f = 0; f < frames; f += 1) {
    r.clock.ms += 1000 / 60;
    const read = (held: Held | undefined) => (typeof held === "function" ? held(f) : held);
    const mine = read(inputs[0]);
    if (mine) r.host.setLocalInput(mine);
    r.guests.forEach((guest, i) => {
      const input = read(inputs[i + 1]);
      if (input) guest.setInput(input);
      guest.tick();
    });
    r.host.advance(1 / 60);
  }
}

const walkRight: PlayerInput = { ...NO_INPUT, move: { x: 1, y: 0 } };

describe("room codes", () => {
  it("makes five characters from an alphabet with nothing easy to misread", () => {
    for (let i = 0; i < 200; i += 1) expect(makeRoomCode(counter(i + 1))).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
  });

  it("reads what a person typed", () => {
    expect(parseRoomCode(" k7p-2x ")).toBe("K7P2X");
    expect(parseRoomCode("K7P2")).toBeNull();
    expect(parseRoomCode("K7P2O")).toBeNull();
    expect(parseRoomCode(null)).toBeNull();
  });

  it("round-trips an invite link", () => {
    const url = inviteUrl("https://stackchips.app", "K7P2X");
    expect(url).toBe("https://stackchips.app/stackdead?room=K7P2X");
    expect(roomCodeFromSearch(new URL(url).search)).toBe("K7P2X");
    expect(roomCodeFromSearch("?room=nope")).toBeNull();
    expect(roomCodeFromSearch("")).toBeNull();
  });
});

describe("messages from the network", () => {
  it("keeps an input inside what the sim can take", () => {
    const input = sanitizeInput({ move: { x: 9, y: -9 }, aim: 7, fire: 1, reload: true, interact: "yes", selectWeapon: 99 });
    expect(input).not.toBeNull();
    expect(input?.move).toEqual({ x: 1, y: -1 });
    expect(input?.aim).toBeGreaterThanOrEqual(0);
    expect(input?.aim).toBeLessThan(Math.PI * 2);
    expect(input?.fire).toBe(false);
    expect(input?.reload).toBe(true);
    expect(input?.interact).toBe(false);
    expect(input?.selectWeapon).toBeNull();
  });

  it("drops an input with a number that is not one", () => {
    expect(sanitizeInput({ move: { x: Number.NaN, y: 0 }, aim: 0 })).toBeNull();
    expect(sanitizeInput({ move: { x: 0, y: 0 }, aim: Infinity })).toBeNull();
    expect(sanitizeInput("fire")).toBeNull();
    expect(sanitizeInput(null)).toBeNull();
  });

  it("drops what is not a message", () => {
    expect(parseGuestMessage({ t: "hello" })).toBeNull();
    expect(parseGuestMessage({ t: "dance" })).toBeNull();
    expect(parseInputMessage({ t: "input", seq: "1", input: {} })).toBeNull();
    expect(parseHostMessage({ t: "roster", phase: "party", players: [] })).toBeNull();
    expect(parseHostMessage({ t: "roster", phase: "lobby", players: new Array(9).fill({ pid: "a", seat: 0, name: "a" }) })).toBeNull();
    expect(parseHostMessage("hi")).toBeNull();
  });

  it("refuses a seat or player number nobody can have", () => {
    expect(parseHostMessage({ t: "welcome", to: "c1", pid: "p1", seat: 1 })).not.toBeNull();
    for (const seat of [0, 4, 1.5, -1, 1e9]) expect(parseHostMessage({ t: "welcome", to: "c1", pid: "p1", seat })).toBeNull();
    expect(parseHostMessage({ t: "start", seed: 1, seating: [{ pid: "p1", playerId: 9 }] })).toBeNull();
    expect(parseHostMessage({ t: "roster", phase: "lobby", players: [{ pid: "p1", seat: 1, name: "<i>Bo</i>" }] })).toMatchObject({ players: [{ name: "iBoi" }] });
  });

  it("cleans a name", () => {
    expect(parseGuestMessage({ t: "hello", v: 1, name: "  <b>Ann</b>  " })).toMatchObject({ name: "bAnnb" });
    expect(parseGuestMessage({ t: "hello", v: 1, name: "" })).toMatchObject({ name: "Player" });
  });
});

describe("snapshots", () => {
  function busyState(players: number): SimState {
    const state = createState(11, ARENA, undefined, players);
    state.wave.number = 18;
    state.wave.breakLeft = 0.1;
    for (let i = 0; i < 60 * 40; i += 1) {
      // Keep everyone standing so the zombies keep coming.
      for (const player of state.players) player.health = player.maxHealth;
      step(state, state.players.map(() => NO_INPUT));
    }
    return state;
  }

  it("brings back what a guest needs to draw the run", () => {
    const state = busyState(2);
    expect(state.enemies.length).toBeGreaterThan(10);
    const events = encodeEvents(state.events);
    const wire = JSON.parse(JSON.stringify({ body: encodeSnapshot(state), events })) as { body: unknown; events: unknown[] };
    const copy = snapshotDecoder(ARENA)(wire.body, wire.events);

    expect(copy.players).toHaveLength(2);
    expect(copy.status).toBe(state.status);
    expect(copy.time).toBeCloseTo(state.time, 1);
    expect(copy.wave.number).toBe(state.wave.number);
    expect(copy.wave.queue).toHaveLength(state.wave.queue.length);
    expect(copy.enemies.map((e) => e.id)).toEqual(state.enemies.map((e) => e.id));
    expect(copy.enemies[0].pos.x).toBeCloseTo(state.enemies[0].pos.x, 0);
    expect(copy.enemies[0].defId).toBe(state.enemies[0].defId);
    expect(copy.players[1].pos.x).toBeCloseTo(state.players[1].pos.x, 1);
    expect(copy.players[1].weaponIds).toEqual(state.players[1].weaponIds);
    expect(copy.arena).toBe(ARENA);
    expect(copy.walls.length).toBe(state.walls.length);
  }, 30_000);

  it("is small enough to send fifteen times a second", () => {
    const state = busyState(4);
    const bytes = JSON.stringify({ n: 1, body: encodeSnapshot(state), events: encodeEvents(state.events) }).length;
    console.info(`snapshot with ${state.enemies.length} zombies and 4 players: ${bytes} bytes`);
    expect(bytes).toBeLessThan(24_000);
  }, 30_000);

  it("rebuilds the walls when a door opens", () => {
    const state = createState(3, ARENA, undefined, 2);
    const decode = snapshotDecoder(ARENA);
    const before = decode(JSON.parse(JSON.stringify(encodeSnapshot(state))), []).walls.length;
    const door = ARENA.doors?.[0];
    if (!door) return;
    state.doorsOpen = [door.id];
    const after = decode(JSON.parse(JSON.stringify(encodeSnapshot(state))), []).walls.length;
    expect(after).toBe(before - 1);
  });

  it("follows the host to the Town Square when the bus goes, and back to the farm for a new run", () => {
    const state = createState(3, ARENA, undefined, 2);
    const decode = snapshotDecoder(ARENA);
    const send = () => decode(JSON.parse(JSON.stringify(encodeSnapshot(state))), []);
    expect(send().arena).toBe(ARENA);
    state.arena = TOWN_ARENA;
    state.walls = wallsWithDoors(TOWN_ARENA, []);
    const town = send();
    expect(town.arena).toBe(TOWN_ARENA);
    expect(town.walls).toHaveLength(TOWN_ARENA.walls.length);
    state.arena = ARENA;
    state.walls = wallsWithDoors(ARENA, []);
    expect(send().arena).toBe(ARENA);
  });

  it("treats a snapshot with no map named as the farm", () => {
    const state = createState(3, ARENA, undefined, 2);
    const body = JSON.parse(JSON.stringify(encodeSnapshot(state))) as { chapter?: number };
    delete body.chapter;
    expect(snapshotDecoder(ARENA)(body, []).arena).toBe(ARENA);
  });

  it("does not let a host slip in anything the scene would throw on", () => {
    const decode = snapshotDecoder(ARENA);
    const state = createState(11, ARENA, undefined, 2);
    const body = JSON.parse(JSON.stringify(encodeSnapshot(state)));
    const row = [1, Object.keys(ENEMIES)[0], 5, 6, 0, 1, 1, 0, 0, 0, { defId: "nope", pos: null, frozen: 2, act: "x" }];
    const [enemy] = decode({ ...body, enemies: [row] }, []).enemies;
    expect(enemy).toMatchObject({ defId: row[1], pos: { x: 5, y: 6 }, frozen: 2 });
    expect(enemy.act).toBeUndefined();

    expect(decode(body, [{ type: "kill", defId: "nope", pos: { x: 0, y: 0 } }, { type: "blast", pos: null }]).events).toEqual([]);
    const players = body.rest.players.map((player: object) => ({ ...player, weaponIds: ["nope"] }));
    expect(() => decode({ ...body, rest: { ...body.rest, players } }, [])).toThrow();
  });

  it("does not trust a queue size or a zombie kind", () => {
    const decode = snapshotDecoder(ARENA);
    const state = createState(11, ARENA, undefined, 2);
    const body = encodeSnapshot(state);
    expect(decode({ ...body, wave: { ...body.wave, left: 1e12 } }, []).wave.queue.length).toBeLessThanOrEqual(5000);
    expect(decode(body, [null, 7, { type: "nuke", pos: { x: 0, y: 0 } }]).events).toHaveLength(1);
    expect(() => decode({ ...body, grenades: [null] }, [])).toThrow();
    expect(() => decode({ ...body, rest: { ...body.rest, players: [{ pos: { x: 0, y: 0 } }] } }, [])).toThrow();
    expect(() => decode({ ...body, enemies: [[1, "dragon", 0, 0, 0, 1, 1, 0, 0, 0, 0]] }, [])).toThrow();
  });

  it("refuses a body that is not a snapshot", () => {
    const decode = snapshotDecoder(ARENA);
    expect(() => decode({}, [])).toThrow();
    expect(() => decode(null, [])).toThrow();
  });
});

describe("a room", () => {
  it("lists everyone who has joined", async () => {
    const r = await room(2);
    expect(r.host.roster.map((p) => p.name)).toEqual(["Host", "Guest 1", "Guest 2"]);
    expect(r.guests[0].roster.map((p) => p.seat)).toEqual([0, 1, 2]);
    expect(r.guests[1].status).toBe("lobby");
  });

  it("turns away a fourth guest", async () => {
    const r = await room(3);
    const late = createGuest({ transport: r.hub.connect(), name: "Late", now: () => r.clock.ms });
    await expect(late.join()).rejects.toThrow("full");
    expect(late.closeReason).toBe("full");
    expect(r.host.roster).toHaveLength(4);
  });

  it("turns away someone once the run has started", async () => {
    const r = await room(1);
    r.host.start();
    const late = createGuest({ transport: r.hub.connect(), now: () => r.clock.ms });
    await expect(late.join()).rejects.toThrow("started");
  });

  it("gives up when nobody is hosting", async () => {
    const hub = createMemoryHub();
    let ms = 0;
    const lone = createGuest({ transport: hub.connect(), now: () => ms });
    const joined = lone.join();
    joined.catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 0));
    // Nobody answers; time passes beyond the give-up point.
    ms += 7000;
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await expect(joined).rejects.toThrow("no-room");
    expect(lone.closeReason).toBe("no-room");
  });

  it("settles a join that is abandoned", async () => {
    const hub = createMemoryHub();
    const early = createGuest({ transport: hub.connect() });
    const beforeConnected = early.join();
    early.leave();
    await expect(beforeConnected).rejects.toThrow("left");

    const late = createGuest({ transport: hub.connect() });
    const waiting = late.join();
    waiting.catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 0));
    late.leave();
    await expect(waiting).rejects.toThrow("left");
  });

  it("drops a guest who leaves the lobby", async () => {
    const r = await room(2);
    r.guests[0].leave();
    expect(r.host.roster.map((p) => p.name)).toEqual(["Host", "Guest 2"]);
  });

  it("drops a guest who goes quiet in the lobby", async () => {
    const r = await room(2);
    r.hub.cut(r.links[1]);
    r.clock.ms += 9000;
    r.guests[0].tick();
    r.host.advance(1 / 60);
    expect(r.host.roster.map((p) => p.name)).toEqual(["Host", "Guest 1"]);
  });

  it("starts with one player per person", async () => {
    const r = await room(2);
    const state = r.host.start();
    expect(state.players).toHaveLength(3);
    expect(r.guests.map((g) => g.playerId)).toEqual([1, 2]);
    expect(r.guests.every((g) => g.status === "playing")).toBe(true);
    expect(r.guests[0].state?.players).toHaveLength(3);
  });
});

describe("a run", () => {
  it("moves each guest's own player and nobody else's", async () => {
    const r = await room(2);
    const state = r.host.start();
    const before = state.players.map((p) => p.pos.x);
    play(r, 1, [null, walkRight, null]);
    expect(state.players[1].pos.x).toBeGreaterThan(before[1] + 30);
    expect(state.players[0].pos.x).toBeCloseTo(before[0], 5);
    expect(state.players[2].pos.x).toBeCloseTo(before[2], 5);
  });

  it("moves the host's player from the host's own input", async () => {
    const r = await room(1);
    const state = r.host.start();
    const before = state.players[0].pos.x;
    play(r, 0.5, [walkRight, null]);
    expect(state.players[0].pos.x).toBeGreaterThan(before + 20);
  });

  it("shows every guest the same run the host is running", async () => {
    const r = await room(2);
    const state = r.host.start();
    play(r, 3, [walkRight, null, null]);
    for (const guest of r.guests) {
      expect(guest.state).not.toBeNull();
      expect(guest.state?.time ?? 0).toBeGreaterThan(state.time - 0.5);
      expect(guest.state?.players[0].pos.x).toBeGreaterThan(state.players[0].pos.x - 20);
    }
  });

  it("moves a player only for the device that joined as them", async () => {
    const r = await room(2);
    const state = r.host.start();
    const before = state.players[2].pos.x;
    const stranger = r.hub.connect();
    await stranger.join([inputTopic(2)]);
    for (let seq = 1; seq < 30; seq += 1) {
      stranger.send(inputTopic(2), { t: "input", seq, input: walkRight });
      r.links[0].send(inputTopic(2), { t: "input", seq, input: walkRight });
    }
    play(r, 0.5, [null, null, null]);
    expect(state.players[2].pos.x).toBeCloseTo(before, 5);
  });

  it("ignores an input that is older than one it has seen", async () => {
    const r = await room(1);
    const state = r.host.start();
    r.links[0].send(inputTopic(1), { t: "input", seq: 50, input: NO_INPUT });
    const before = state.players[1].pos.x;
    r.links[0].send(inputTopic(1), { t: "input", seq: 10, input: walkRight });
    r.host.advance(0.2);
    expect(state.players[1].pos.x).toBeCloseTo(before, 5);
  });

  it("does not let anyone but the host speak for the host", async () => {
    const r = await room(2);
    r.host.start();
    play(r, 0.5);
    const real = r.hub.log.findLast((entry) => (entry.message as { t?: string }).t === "snap");
    const seen = r.guests[0].state?.time ?? 0;
    const stranger = r.hub.connect();
    await stranger.join([MAIN_TOPIC]);
    for (const poser of [stranger, r.links[1]]) {
      poser.send(MAIN_TOPIC, { ...(real?.message as object), n: 1e15 });
      poser.send(MAIN_TOPIC, { t: "roster", phase: "lobby", players: [] });
      poser.send(MAIN_TOPIC, { t: "bye", reason: "host-left" });
    }
    expect(r.guests[0].status).toBe("playing");
    play(r, 0.5);
    expect(r.guests[0].state?.time ?? 0).toBeGreaterThan(seen);
  });

  it("does not let a stranger make a guest leave", async () => {
    const r = await room(1);
    const stranger = r.hub.connect();
    await stranger.join([MAIN_TOPIC]);
    stranger.send(MAIN_TOPIC, { t: "leave" });
    expect(r.host.roster).toHaveLength(2);
  });

  it("stops reading a guest who has gone quiet", async () => {
    const r = await room(1);
    const state = r.host.start();
    play(r, 0.5, [null, walkRight]);
    expect(state.players[1].moving).toBe(true);
    // The guest keeps pressing but nothing reaches the host.
    r.hub.cut(r.links[0]);
    r.clock.ms += GUEST_SILENCE_MS + 500;
    r.host.advance(1 / 60);
    expect(state.players[1].moving).toBe(false);
  });

  it("sends a one-press button once, however many steps follow", async () => {
    const r = await room(1);
    const state = r.host.start();
    const player = state.players[1];
    const spent = player.ammo[0];
    play(r, 0.3, [null, { ...NO_INPUT, fire: true }]);
    expect(player.ammo[0]).toBeLessThan(spent);
    const afterShots = player.ammo[0];
    play(r, 0.05, [null, { ...NO_INPUT, reload: true }]);
    play(r, 0.05, [null, NO_INPUT]);
    // A single reload press starts one reload; it does not restart it every step.
    expect(player.reloadLeft).toBeGreaterThan(0);
    expect(afterShots).toBeLessThan(spent);
  });

  it("ends the run for everyone when everyone is down", async () => {
    const r = await room(1);
    const state = r.host.start();
    // Two zombies at the door and one hit point each: the sim itself has to notice the last one go down.
    for (const player of state.players) player.health = 1;
    for (const player of state.players) {
      state.enemies.push({ id: 900 + player.id, defId: "walker", pos: { x: player.pos.x + 30, y: player.pos.y }, facing: 0, health: 50, maxHealth: 50, cooldown: 0, hurt: 0, stagger: 0, strike: 0 });
    }
    play(r, 5);
    expect(state.status).toBe("dead");
    expect(r.host.phase).toBe("ended");
    expect(r.guests[0].status).toBe("ended");
    expect(r.guests[0].state?.status).toBe("dead");
  });

  it("closes the guest's run when the host leaves", async () => {
    const r = await room(2);
    r.host.start();
    r.host.close();
    expect(r.guests.map((g) => g.status)).toEqual(["closed", "closed"]);
    expect(r.guests[0].closeReason).toBe("host-left");
  });

  it("closes the guest's run when the host goes silent", async () => {
    const r = await room(1);
    r.host.start();
    play(r, 0.5);
    r.clock.ms += HOST_SILENCE_MS + 500;
    r.guests[0].tick();
    expect(r.guests[0].status).toBe("closed");
    expect(r.guests[0].closeReason).toBe("host-silent");
  });

  it("waits longer for a host whose game is still loading", async () => {
    const r = await room(1);
    r.host.start();
    r.clock.ms += HOST_SILENCE_MS + 500;
    r.guests[0].tick();
    expect(r.guests[0].status).toBe("playing");
    r.clock.ms += HOST_LOADING_MS;
    r.guests[0].tick();
    expect(r.guests[0].closeReason).toBe("host-silent");
  });

  it("ignores snapshots that arrive late", async () => {
    const r = await room(1);
    r.host.start();
    play(r, 1);
    const seen = r.guests[0].state?.time ?? 0;
    const old = r.hub.log.find((entry) => (entry.message as { t?: string; n?: number }).t === "snap");
    r.hostLink.send(MAIN_TOPIC, old?.message);
    expect(r.guests[0].state?.time ?? 0).toBeGreaterThanOrEqual(seen);
  });

  it("stays inside Realtime's message budget with four players", async () => {
    const r = await room(3);
    r.host.start();
    const start = r.hub.events;
    // Everyone swings their aim every frame, so every input is worth sending: the worst a room can do.
    const sweeping = (f: number): PlayerInput => ({ ...walkRight, aim: (f % 360) / 57 });
    play(r, 10, [sweeping, sweeping, sweeping, sweeping]);
    const perSecond = (r.hub.events - start) / 10;
    console.info(`4 players: ${Math.round(perSecond)} Realtime messages a second`);
    expect(perSecond).toBeLessThan(170);
  });
});

describe("the sim stays untouched by the net layer", () => {
  it("steps a state the same whether or not it is sent anywhere", () => {
    const a = createState(5, ARENA, undefined, 2);
    const b = createState(5, ARENA, undefined, 2);
    for (let i = 0; i < 300; i += 1) {
      step(a, [walkRight, NO_INPUT], STEP_SECONDS);
      step(b, [walkRight, NO_INPUT], STEP_SECONDS);
      encodeSnapshot(b);
    }
    expect(b.players[0].pos).toEqual(a.players[0].pos);
    expect(b.rng).toBe(a.rng);
  });
});

describe("drawing between two pictures", () => {
  it("puts things part of the way along, and snaps what the game moved", async () => {
    const { blendStates } = await import("./interpolate");
    const a = createState(1, ARENA, undefined, 2);
    const b = createState(1, ARENA, undefined, 2);
    b.players[0].pos = { x: a.players[0].pos.x + 40, y: a.players[0].pos.y };
    b.players[1].pos = { x: a.players[1].pos.x + 900, y: a.players[1].pos.y };
    b.events.push({ type: "wave", number: 2 });
    const half = blendStates(a, b, 0.5);
    expect(half.players[0].pos.x).toBeCloseTo(a.players[0].pos.x + 20, 5);
    // A jump that long is a portal or a respawn, not a walk.
    expect(half.players[1].pos.x).toBe(b.players[1].pos.x);
    expect(half.events).toEqual([]);
    expect(blendStates(a, b, 5).players[0].pos.x).toBe(b.players[0].pos.x);
    expect(blendStates(a, b, -1).players[0].pos.x).toBe(a.players[0].pos.x);
  });
});

describe("keeping a run going", () => {
  it("covers the same time once however many places call it", async () => {
    const r = await room(1);
    const state = r.host.start();
    r.host.tickTo(1000);
    // A frame loop and a background timer both report the same moments.
    for (let ms = 1000; ms <= 3000; ms += 25) {
      r.host.tickTo(ms);
      r.host.tickTo(ms);
    }
    expect(state.time).toBeGreaterThan(1.9);
    expect(state.time).toBeLessThan(2.1);
  });

  it("tells a guest who missed the start that the run is on", async () => {
    const r = await room(1);
    r.hub.cut(r.links[0]);
    r.host.start();
    r.hub.heal(r.links[0]);
    expect(r.guests[0].status).toBe("lobby");
    play(r, 3);
    expect(r.guests[0].status).toBe("playing");
    expect(r.guests[0].playerId).toBe(1);
  });

  it("starts another run with the same people", async () => {
    const r = await room(2);
    const first = r.host.start();
    for (const player of first.players) player.health = 1;
    for (const player of first.players) first.enemies.push({ id: 900 + player.id, defId: "walker", pos: { x: player.pos.x + 30, y: player.pos.y }, facing: 0, health: 50, maxHealth: 50, cooldown: 0, hurt: 0, stagger: 0, strike: 0 });
    play(r, 5);
    expect(r.host.phase).toBe("ended");
    expect(r.guests.map((g) => g.status)).toEqual(["ended", "ended"]);

    r.host.rematch();
    expect(r.host.phase).toBe("lobby");
    expect(r.guests.map((g) => g.status)).toEqual(["lobby", "lobby"]);
    expect(r.guests.map((g) => g.playerId)).toEqual([null, null]);

    const second = r.host.start();
    expect(second).not.toBe(first);
    expect(second.status).toBe("playing");
    expect(second.players).toHaveLength(3);
    play(r, 1, [null, walkRight, null]);
    expect(r.guests.map((g) => g.status)).toEqual(["playing", "playing"]);
    expect(r.guests[0].state?.status).toBe("playing");
    expect(second.players[1].pos.x).toBeGreaterThan(second.players[2].pos.x - 41);
  });

  it("does not drop guests who wait through the end card", async () => {
    const r = await room(1);
    const state = r.host.start();
    state.players.forEach((p) => (p.health = 1));
    state.players.forEach((p) => state.enemies.push({ id: 900 + p.id, defId: "walker", pos: { x: p.pos.x + 30, y: p.pos.y }, facing: 0, health: 50, maxHealth: 50, cooldown: 0, hurt: 0, stagger: 0, strike: 0 }));
    play(r, 5);
    expect(r.host.phase).toBe("ended");
    play(r, 20);
    r.host.rematch();
    expect(r.host.roster).toHaveLength(2);
    expect(r.guests[0].status).toBe("lobby");
  });

  function endRun(r: Room, state: SimState): void {
    for (const player of state.players) player.health = 1;
    for (const player of state.players) state.enemies.push({ id: 900 + player.id, defId: "walker", pos: { x: player.pos.x + 30, y: player.pos.y }, facing: 0, health: 50, maxHealth: 50, cooldown: 0, hurt: 0, stagger: 0, strike: 0 });
    play(r, 5);
    expect(r.host.phase).toBe("ended");
  }

  it("leaves out a guest who dropped during the run when the next one starts", async () => {
    const r = await room(2);
    const first = r.host.start();
    r.hub.cut(r.links[1]);
    endRun(r, first);
    r.host.rematch();
    expect(r.host.roster.map((entry) => entry.name)).toEqual(["Host", "Guest 1"]);
    expect(r.host.start().players).toHaveLength(2);
  });

  it("carries a one-frame tap of the trigger to the host", async () => {
    const r = await room(1);
    const state = r.host.start();
    const spent = state.players[1].ammo[0];
    play(r, 0.5, [null, NO_INPUT]);
    // A send has just gone out; the tap lands before the next one is due.
    r.clock.ms += 100;
    r.guests[0].setInput(walkRight);
    r.clock.ms += 16;
    r.guests[0].setInput({ ...walkRight, fire: true });
    r.clock.ms += 16;
    r.guests[0].setInput(walkRight);
    play(r, 0.3, [null, walkRight]);
    expect(state.players[1].ammo[0]).toBeLessThan(spent);
  });

  it("gets a guest out of the end card when it missed the lobby and the host started again", async () => {
    const r = await room(1);
    const first = r.host.start();
    endRun(r, first);
    r.hub.cut(r.links[0]);
    r.host.rematch();
    r.host.start();
    r.hub.heal(r.links[0]);
    expect(r.guests[0].status).toBe("ended");
    play(r, 3);
    expect(r.guests[0].status).toBe("playing");
    expect(r.guests[0].state?.status).toBe("playing");
  });
});
