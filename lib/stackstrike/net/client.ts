import { ARENA } from "../content";
import { NO_INPUT } from "../sim";
import type { Arena, PlayerInput, SimState } from "../types";
import { cleanName, HOST_SILENCE_MS, INPUT_HZ, INPUT_KEEPALIVE_MS, inputTopic, MAIN_TOPIC, parseHostMessage, PROTOCOL_VERSION, type ByeReason, type InputMessage, type Phase, type RejectReason, type RosterEntry } from "./protocol";
import { snapshotDecoder } from "./snapshot";
import type { NetTransport } from "./transport";

/** The hello is sent again this often until the host answers, and then as a heartbeat while in the lobby. */
const HELLO_EVERY_MS = 1000;
const JOIN_GIVE_UP_MS = 6000;

export type GuestStatus = "joining" | "lobby" | "playing" | "ended" | "closed";
export type CloseReason = ByeReason | RejectReason | "no-room" | "host-silent" | "left";

export interface GuestOptions {
  transport: NetTransport;
  name?: string;
  arena?: Arena;
  now?: () => number;
  /** For the client id. In [0, 1). Tests pass their own. */
  random?: () => number;
}

export interface GuestSession {
  readonly status: GuestStatus;
  readonly roster: RosterEntry[];
  /** Which player in `SimState.players` is this person. Null until the run starts. */
  readonly playerId: number | null;
  /** The latest picture of the run from the host. Null until the first one. */
  readonly state: SimState | null;
  /** Why the session closed, once it has. */
  readonly closeReason: CloseReason | null;
  /** Finds the room and takes a seat. Rejects if there is no room, it is full, or it has started. */
  join(): Promise<void>;
  /** What this person is doing right now. Call it every frame; it decides what is worth sending. */
  setInput(input: PlayerInput): void;
  /** Call now and then, with real time, so a silent host is noticed and the input goes out on time. */
  tick(): void;
  onState(handler: (state: SimState) => void): () => void;
  onRoster(handler: (roster: RosterEntry[], phase: Phase) => void): () => void;
  onClose(handler: (reason: CloseReason) => void): () => void;
  leave(): void;
}

function sameInput(a: PlayerInput, b: PlayerInput): boolean {
  return (
    a.move.x === b.move.x && a.move.y === b.move.y && a.aim === b.aim && a.fire === b.fire && a.interact === b.interact &&
    a.reload === b.reload && a.melee === b.melee && !!a.grenade === !!b.grenade && a.selectWeapon === b.selectWeapon
  );
}

export function createGuest(options: GuestOptions): GuestSession {
  const { transport, arena = ARENA } = options;
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const name = cleanName(options.name, "Player");
  const clientId = `c${Math.floor(random() * 36 ** 8).toString(36).padStart(8, "0")}${Math.floor(random() * 36 ** 8).toString(36).padStart(8, "0")}`;
  const decode = snapshotDecoder(arena);
  const stateHandlers = new Set<(state: SimState) => void>();
  const rosterHandlers = new Set<(roster: RosterEntry[], phase: Phase) => void>();
  const closeHandlers = new Set<(reason: CloseReason) => void>();
  const stops: (() => void)[] = [];

  let status: GuestStatus = "joining";
  let closeReason: CloseReason | null = null;
  let roster: RosterEntry[] = [];
  let pid: string | null = null;
  let seat = 0;
  let playerId: number | null = null;
  let seed: number | null = null;
  let state: SimState | null = null;
  let lastTick = 0;
  let lastHeardHost = now();
  let lastHello = 0;
  let seq = 0;
  let lastSent: PlayerInput | null = null;
  let lastSentAt = 0;
  /** What the person wants now, plus any one-press button since the last send. */
  let wanted: PlayerInput = NO_INPUT;
  /** A one-frame tap of fire or use, kept until a send has carried it. */
  let firedSince = false;
  let usedSince = false;
  let settleJoin: { resolve: () => void; reject: (error: Error) => void } | null = null;
  let retry: ReturnType<typeof setInterval> | null = null;

  function stopRetry() {
    if (retry !== null) clearInterval(retry);
    retry = null;
  }

  function close(reason: CloseReason) {
    if (status === "closed") return;
    status = "closed";
    closeReason = reason;
    stopRetry();
    for (const stop of stops) stop();
    transport.close();
    for (const handler of closeHandlers) handler(reason);
  }

  function hello() {
    lastHello = now();
    transport.send(MAIN_TOPIC, { t: "hello", v: PROTOCOL_VERSION, clientId, name });
  }

  function onHost(raw: unknown) {
    const message = parseHostMessage(raw);
    if (!message || status === "closed") return;
    lastHeardHost = now();
    switch (message.t) {
      case "welcome":
        if (message.to !== clientId) return;
        pid = message.pid;
        seat = message.seat;
        if (status === "joining") {
          stopRetry();
          status = "lobby";
          void transport.join([inputTopic(seat)]).then(() => settleJoin?.resolve(), (error: unknown) => settleJoin?.reject(error instanceof Error ? error : new Error("Could not join the room")));
        }
        return;
      case "reject":
        if (message.to !== clientId) return;
        settleJoin?.reject(new Error(message.reason));
        close(message.reason);
        return;
      case "roster":
        roster = message.players;
        // The host started over: everyone is back in the lobby, waiting for the next start.
        if (message.phase === "lobby" && (status === "playing" || status === "ended")) {
          status = "lobby";
          playerId = null;
          state = null;
          lastSent = null;
          wanted = NO_INPUT;
        }
        for (const handler of rosterHandlers) handler(roster, message.phase);
        // A roster that no longer has us means the host dropped us for being silent.
        if (pid && !roster.some((entry) => entry.pid === pid) && status !== "joining") close("closed");
        return;
      case "start": {
        const mine = message.seating.find((entry) => entry.pid === pid);
        if (!mine) {
          close("closed");
          return;
        }
        // The host repeats this now and then. A new seed means a new run, even if the lobby roster never arrived.
        if (status === "ended" && message.seed !== seed) {
          state = null;
          lastTick = 0;
          lastSent = null;
          wanted = NO_INPUT;
          status = "lobby";
        }
        seed = message.seed;
        playerId = mine.playerId;
        // Once the run is over a repeat of the same start changes nothing.
        if (status === "lobby" || status === "playing") status = "playing";
        else if (status === "ended" && state === null) status = "playing";
        return;
      }
      case "snap": {
        if (message.n <= lastTick) return;
        let decoded: SimState;
        try {
          decoded = decode(message.body, message.events);
        } catch {
          return;
        }
        lastTick = message.n;
        state = decoded;
        if (decoded.status !== "playing") status = "ended";
        for (const handler of stateHandlers) handler(decoded);
        return;
      }
      case "bye":
        close(message.reason);
        return;
    }
  }

  function sendInput(force: boolean) {
    if (status !== "playing" || !pid) return;
    const time = now();
    const changed = !lastSent || !sameInput(wanted, lastSent);
    if (!force && time - lastSentAt < 1000 / INPUT_HZ) return;
    if (!changed && time - lastSentAt < INPUT_KEEPALIVE_MS) return;
    seq += 1;
    const message: InputMessage = { t: "input", clientId, seq, input: wanted };
    transport.send(inputTopic(seat), message);
    lastSent = wanted;
    lastSentAt = time;
    // The one-press buttons went out with this message; they must not go out again.
    firedSince = false;
    usedSince = false;
    wanted = { ...wanted, reload: false, melee: false, grenade: false, selectWeapon: null };
    lastSent = wanted;
  }

  return {
    get status() {
      return status;
    },
    get roster() {
      return roster;
    },
    get playerId() {
      return playerId;
    },
    get state() {
      return state;
    },
    get closeReason() {
      return closeReason;
    },
    async join() {
      await transport.join([MAIN_TOPIC]);
      stops.push(transport.on(MAIN_TOPIC, onHost));
      const joined = new Promise<void>((resolve, reject) => {
        settleJoin = { resolve, reject };
      });
      const started = now();
      lastHeardHost = started;
      hello();
      // The host may not have heard the first hello: ask again until it answers or we give up.
      retry = setInterval(() => {
        if (status !== "joining") {
          stopRetry();
          return;
        }
        if (now() - started > JOIN_GIVE_UP_MS) {
          settleJoin?.reject(new Error("no-room"));
          close("no-room");
          return;
        }
        hello();
      }, HELLO_EVERY_MS);
      await joined;
    },
    setInput(input) {
      // Keep a press made since the last send, so a frame that skips the send does not lose it.
      firedSince ||= input.fire;
      usedSince ||= input.interact;
      wanted = { ...input, fire: input.fire || firedSince, interact: input.interact || usedSince, reload: input.reload || wanted.reload, melee: input.melee || wanted.melee, grenade: input.grenade || !!wanted.grenade, selectWeapon: input.selectWeapon ?? wanted.selectWeapon };
      sendInput(false);
    },
    tick() {
      if (status === "closed") return;
      const time = now();
      if ((status === "lobby" || status === "ended") && time - lastHello >= HELLO_EVERY_MS * 2) hello();
      if (status === "playing") sendInput(false);
      if ((status === "lobby" || status === "playing" || status === "ended") && time - lastHeardHost > HOST_SILENCE_MS) close("host-silent");
    },
    onState(handler) {
      stateHandlers.add(handler);
      return () => stateHandlers.delete(handler);
    },
    onRoster(handler) {
      rosterHandlers.add(handler);
      return () => rosterHandlers.delete(handler);
    },
    onClose(handler) {
      closeHandlers.add(handler);
      return () => closeHandlers.delete(handler);
    },
    leave() {
      if (status === "closed") return;
      if (status !== "joining") transport.send(MAIN_TOPIC, { t: "leave", clientId });
      close("left");
    },
  };
}
