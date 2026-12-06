import { ARENA } from "../content";
import { createState, NO_INPUT, step, STEP_SECONDS } from "../sim";
import type { Arena, PlayerInput, SimEvent, SimState } from "../types";
import { cleanName, GUEST_SEATS, GUEST_SILENCE_MS, inputTopic, MAIN_TOPIC, parseGuestMessage, parseInputMessage, PROTOCOL_VERSION, SNAPSHOT_HZ, type HostMessage, type Phase, type RosterEntry } from "./protocol";
import { encodeEvents, encodeSnapshot } from "./snapshot";
import type { NetTransport } from "./transport";

/** A guest who has stopped answering while still in the lobby is dropped after this long. */
const LOBBY_SILENCE_MS = 8000;
/** Real time handed to `advance` in one go is cut to this, so a tab that slept does not run a minute of game at once. */
const MAX_ADVANCE = 0.25;
const STEPS_PER_SNAPSHOT = Math.max(1, Math.round(1 / (STEP_SECONDS * SNAPSHOT_HZ)));
/** Events kept for the next snapshot, so one message cannot grow without limit. */
const MAX_PENDING_EVENTS = 240;
/** Every this many snapshots (two seconds) the start message goes out again. */
const START_REMINDER_EVERY = SNAPSHOT_HZ * 2;

export interface HostOptions {
  transport: NetTransport;
  hostName?: string;
  arena?: Arena;
  operatorId?: string;
  /** Milliseconds on a wall clock. Tests pass their own. */
  now?: () => number;
  /** In [0, 1). Tests pass their own. */
  random?: () => number;
}

interface Guest {
  clientId: string;
  pid: string;
  seat: number;
  name: string;
  lastHeard: number;
  lastSeq: number;
  /** The latest input, with its one-press buttons still set until a step has used them. */
  held: PlayerInput;
  fresh: boolean;
  playerId: number;
}

export interface HostSession {
  readonly phase: Phase;
  /** The run, once it has started. This is the truth: guests only draw copies of it. */
  readonly state: SimState | null;
  readonly roster: RosterEntry[];
  /** Joins the room's channels. Resolves when guests can reach the host. */
  open(): Promise<void>;
  /** Locks the room and starts the run with everyone who is in it. */
  start(): SimState;
  /** What the person at the host's screen is doing. Seat 0. */
  setLocalInput(input: PlayerInput): void;
  /** Moves the run on by real time. Call it every frame; it takes fixed steps. */
  advance(seconds: number): void;
  /**
   * Moves the run on to this moment (a `performance.now()` reading). Safe to call from two places, such as a
   * frame loop and a timer that keeps running while the tab is hidden: each only covers the time since the last.
   */
  tickTo(nowMs: number): void;
  /** After a run has ended: back to the lobby with the same people, ready to start another. */
  rematch(): void;
  /** Called after every fixed step, so the screen can read that step's events before the next one clears them. */
  onStep(handler: (state: SimState) => void): () => void;
  onRoster(handler: (roster: RosterEntry[], phase: Phase) => void): () => void;
  /** Tells everyone the host is leaving and shuts the link. The run ends for all of them. */
  close(): void;
}

function pulses(held: PlayerInput): PlayerInput {
  return { ...held, reload: false, melee: false, grenade: false, selectWeapon: null };
}

export function createHost(options: HostOptions): HostSession {
  const { transport, arena = ARENA, operatorId = "vanguard" } = options;
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const hostName = cleanName(options.hostName, "Host");
  const guests = new Map<string, Guest>();
  const stepHandlers = new Set<(state: SimState) => void>();
  const rosterHandlers = new Set<(roster: RosterEntry[], phase: Phase) => void>();
  const stops: (() => void)[] = [];

  let phase: Phase = "lobby";
  let state: SimState | null = null;
  let local: PlayerInput = NO_INPUT;
  let localFresh = false;
  let accumulator = 0;
  let stepsSinceSnapshot = 0;
  let tick = 0;
  let pending: SimEvent[] = [];
  let opened = false;
  let closed = false;
  let lastTickAt: number | null = null;
  /** Sent again now and then, so a guest that missed it still finds out it is in the run. */
  let startMessage: HostMessage | null = null;

  const newPid = () => `p${Math.floor(random() * 36 ** 6).toString(36).padStart(6, "0")}`;
  const send = (message: HostMessage) => transport.send(MAIN_TOPIC, message);

  function roster(): RosterEntry[] {
    const list: RosterEntry[] = [{ pid: "host", seat: 0, name: hostName }];
    for (const guest of [...guests.values()].sort((a, b) => a.seat - b.seat)) list.push({ pid: guest.pid, seat: guest.seat, name: guest.name });
    return list;
  }

  function announce() {
    const list = roster();
    send({ t: "roster", phase, players: list });
    for (const handler of rosterHandlers) handler(list, phase);
  }

  function onGuestMessage(raw: unknown) {
    const message = parseGuestMessage(raw);
    if (!message || closed) return;
    const known = guests.get(message.clientId);
    if (message.t === "leave") {
      if (!known) return;
      // In a run the player stays as a body: pulling them out would shift everyone's player number.
      if (phase === "lobby") guests.delete(message.clientId);
      else known.lastHeard = 0;
      announce();
      return;
    }
    if (message.v !== PROTOCOL_VERSION) {
      send({ t: "reject", to: message.clientId, reason: "version" });
      return;
    }
    if (known) {
      known.lastHeard = now();
      send({ t: "welcome", to: known.clientId, pid: known.pid, seat: known.seat });
      return;
    }
    if (phase !== "lobby") {
      send({ t: "reject", to: message.clientId, reason: "started" });
      return;
    }
    const seat = GUEST_SEATS.find((candidate) => ![...guests.values()].some((guest) => guest.seat === candidate));
    if (seat === undefined) {
      send({ t: "reject", to: message.clientId, reason: "full" });
      return;
    }
    const guest: Guest = { clientId: message.clientId, pid: newPid(), seat, name: message.name, lastHeard: now(), lastSeq: -1, held: NO_INPUT, fresh: false, playerId: -1 };
    guests.set(guest.clientId, guest);
    send({ t: "welcome", to: guest.clientId, pid: guest.pid, seat });
    announce();
  }

  function onInput(seat: number, raw: unknown) {
    const message = parseInputMessage(raw);
    if (!message || closed) return;
    const guest = guests.get(message.clientId);
    // The seat has to match: a message on seat 2's line cannot steer seat 1.
    if (!guest || guest.seat !== seat || message.seq <= guest.lastSeq) return;
    guest.lastSeq = message.seq;
    guest.lastHeard = now();
    const next = message.input;
    if (guest.fresh) {
      // A press the host has not stepped yet is kept, so two messages between steps do not swallow it.
      next.reload ||= guest.held.reload;
      next.melee ||= guest.held.melee;
      next.grenade ||= guest.held.grenade;
      next.selectWeapon ??= guest.held.selectWeapon;
    }
    guest.held = next;
    guest.fresh = true;
  }

  function inputsForStep(): PlayerInput[] {
    const inputs: PlayerInput[] = [localFresh ? local : pulses(local)];
    localFresh = false;
    const time = now();
    const byPlayer = [...guests.values()].sort((a, b) => a.playerId - b.playerId);
    for (const guest of byPlayer) {
      if (time - guest.lastHeard > GUEST_SILENCE_MS) {
        inputs.push(NO_INPUT);
        continue;
      }
      inputs.push(guest.fresh ? guest.held : pulses(guest.held));
      guest.fresh = false;
    }
    return inputs;
  }

  function sendSnapshot() {
    if (!state) return;
    tick += 1;
    if (startMessage && tick % START_REMINDER_EVERY === 0) send(startMessage);
    send({ t: "snap", n: tick, body: encodeSnapshot(state), events: encodeEvents(pending) });
    pending = [];
    stepsSinceSnapshot = 0;
  }

  function sweepLobby() {
    const time = now();
    let changed = false;
    for (const guest of [...guests.values()]) {
      if (time - guest.lastHeard > LOBBY_SILENCE_MS) {
        guests.delete(guest.clientId);
        changed = true;
      }
    }
    if (changed) announce();
  }

  function advance(seconds: number): void {
    if (closed) return;
    if (phase === "lobby") {
      sweepLobby();
      return;
    }
    if (phase !== "playing" || !state) return;
    accumulator += Math.min(Math.max(seconds, 0), MAX_ADVANCE);
    while (accumulator >= STEP_SECONDS && state.status === "playing") {
      accumulator -= STEP_SECONDS;
      step(state, inputsForStep(), STEP_SECONDS);
      for (const handler of stepHandlers) handler(state);
      if (pending.length < MAX_PENDING_EVENTS) pending.push(...state.events.slice(0, MAX_PENDING_EVENTS - pending.length));
      stepsSinceSnapshot += 1;
      if (stepsSinceSnapshot >= STEPS_PER_SNAPSHOT) sendSnapshot();
    }
    if (state.status !== "playing") {
      sendSnapshot();
      phase = "ended";
      announce();
    }
  }

  return {
    get phase() {
      return phase;
    },
    get state() {
      return state;
    },
    get roster() {
      return roster();
    },
    async open() {
      if (opened) return;
      opened = true;
      await transport.join([MAIN_TOPIC, ...GUEST_SEATS.map(inputTopic)]);
      stops.push(transport.on(MAIN_TOPIC, onGuestMessage));
      for (const seat of GUEST_SEATS) stops.push(transport.on(inputTopic(seat), (raw) => onInput(seat, raw)));
      announce();
    },
    start() {
      if (phase !== "lobby" || !opened) throw new Error("The run can only start from an open lobby");
      const seated = [...guests.values()].sort((a, b) => a.seat - b.seat);
      const seed = (random() * 2 ** 31) >>> 0;
      seated.forEach((guest, index) => {
        guest.playerId = index + 1;
      });
      const created = createState(seed, operatorId, arena, undefined, seated.length + 1);
      state = created;
      phase = "playing";
      startMessage = { t: "start", seed, seating: [{ pid: "host", playerId: 0 }, ...seated.map((guest) => ({ pid: guest.pid, playerId: guest.playerId }))] };
      send(startMessage);
      announce();
      sendSnapshot();
      return created;
    },
    setLocalInput(input) {
      // Presses the host made since the last step stay set until a step has used them.
      if (localFresh) input = { ...input, reload: input.reload || local.reload, melee: input.melee || local.melee, grenade: input.grenade || local.grenade, selectWeapon: input.selectWeapon ?? local.selectWeapon };
      local = input;
      localFresh = true;
    },
    advance,
    tickTo(nowMs) {
      const gap = lastTickAt === null ? 0 : (nowMs - lastTickAt) / 1000;
      lastTickAt = nowMs;
      advance(gap);
    },
    rematch() {
      if (phase !== "ended" || closed) return;
      state = null;
      startMessage = null;
      pending = [];
      accumulator = 0;
      stepsSinceSnapshot = 0;
      lastTickAt = null;
      const time = now();
      for (const guest of [...guests.values()]) {
        // Someone who left or went quiet during the run does not come back as a body in the next one.
        if (time - guest.lastHeard > GUEST_SILENCE_MS) {
          guests.delete(guest.clientId);
          continue;
        }
        guest.playerId = -1;
        guest.fresh = false;
        guest.held = NO_INPUT;
        guest.lastHeard = time;
      }
      phase = "lobby";
      announce();
    },
    onStep(handler) {
      stepHandlers.add(handler);
      return () => stepHandlers.delete(handler);
    },
    onRoster(handler) {
      rosterHandlers.add(handler);
      return () => rosterHandlers.delete(handler);
    },
    close() {
      if (closed) return;
      if (opened) send({ t: "bye", reason: "host-left" });
      closed = true;
      for (const stop of stops) stop();
      transport.close();
    },
  };
}
