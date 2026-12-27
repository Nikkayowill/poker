import { ARENA } from "../content";
import { createState, NO_INPUT, step, STEP_SECONDS } from "../sim";
import type { Arena, PlayerInput, SimEvent, SimState } from "../types";
import { cleanName, GUEST_SEATS, GUEST_SILENCE_MS, inputTopic, MAIN_TOPIC, parseGuestMessage, parseInputMessage, PROTOCOL_VERSION, SNAPSHOT_HZ, type HostMessage, type Phase, type RosterEntry } from "./protocol";
import { encodeEvents, encodeSnapshot } from "./snapshot";
import type { NetTransport } from "./transport";

const LOBBY_SILENCE_MS = 8000;
/** So a tab that slept does not run a minute of game at once. */
const MAX_ADVANCE = 0.25;
const STEPS_PER_SNAPSHOT = Math.max(1, Math.round(1 / (STEP_SECONDS * SNAPSHOT_HZ)));
/** So one message cannot grow without limit. */
const MAX_PENDING_EVENTS = 240;
const START_REMINDER_EVERY = SNAPSHOT_HZ * 2;

export interface HostOptions {
  transport: NetTransport;
  hostName?: string;
  arena?: Arena;
  operatorId?: string;
  now?: () => number;
  random?: () => number;
}

interface Guest {
  clientId: string;
  pid: string;
  seat: number;
  name: string;
  lastHeard: number;
  lastSeq: number;
  held: PlayerInput;
  fresh: boolean;
  playerId: number;
}

export interface HostSession {
  readonly phase: Phase;
  readonly state: SimState | null;
  readonly roster: RosterEntry[];
  open(): Promise<void>;
  start(): SimState;
  setLocalInput(input: PlayerInput): void;
  advance(seconds: number): void;
  /** Takes a `performance.now()` reading. Safe to call from both a frame loop and a timer. */
  tickTo(nowMs: number): void;
  rematch(): void;
  onStep(handler: (state: SimState) => void): () => void;
  onRoster(handler: (roster: RosterEntry[], phase: Phase) => void): () => void;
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
  /** Sent again now and then for a guest that missed it. */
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
