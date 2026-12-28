import { ARENA } from "../farm";
import { NO_INPUT } from "../sim";
import type { Arena, PlayerInput, SimState } from "../types";
import { cleanName, HOST_LOADING_MS, HOST_SILENCE_MS, INPUT_HZ, INPUT_KEEPALIVE_MS, inputTopic, keepPresses, MAIN_TOPIC, parseHostMessage, PROTOCOL_VERSION, releasePresses, type ByeReason, type InputMessage, type Phase, type RejectReason, type RosterEntry } from "./protocol";
import { snapshotDecoder } from "./snapshot";
import type { NetTransport } from "./transport";

const HELLO_EVERY_MS = 1000;
const JOIN_GIVE_UP_MS = 6000;

type GuestStatus = "joining" | "lobby" | "playing" | "ended" | "closed";
export type CloseReason = ByeReason | RejectReason | "no-room" | "host-silent" | "left";

interface GuestOptions {
  transport: NetTransport;
  name?: string;
  arena?: Arena;
  now?: () => number;
}

export interface GuestSession {
  readonly status: GuestStatus;
  readonly roster: RosterEntry[];
  readonly playerId: number | null;
  readonly state: SimState | null;
  readonly closeReason: CloseReason | null;
  join(): Promise<void>;
  setInput(input: PlayerInput): void;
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
  const name = cleanName(options.name, "Player");
  const decode = snapshotDecoder(arena);
  const stateHandlers = new Set<(state: SimState) => void>();
  const rosterHandlers = new Set<(roster: RosterEntry[], phase: Phase) => void>();
  const closeHandlers = new Set<(reason: CloseReason) => void>();
  const stops: (() => void)[] = [];

  let status: GuestStatus = "joining";
  let closeReason: CloseReason | null = null;
  let roster: RosterEntry[] = [];
  /** Whoever welcomed us. Nobody else is listened to after that. */
  let hostId: string | null = null;
  let pid: string | null = null;
  let seat = 0;
  let playerId: number | null = null;
  let seed: number | null = null;
  let state: SimState | null = null;
  let lastTick = 0;
  /** Snapshots seen this run. Until the second one, the host may still be loading. */
  let snapshots = 0;
  let lastHeardHost = now();
  let lastHello = 0;
  let seq = 0;
  let lastSent: PlayerInput | null = null;
  let lastSentAt = 0;
  let wanted: PlayerInput = NO_INPUT;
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
    // Settles a join still waiting, whatever ended it. Does nothing once it has resolved.
    settleJoin?.reject(new Error(reason));
    for (const handler of closeHandlers) handler(reason);
  }

  function hello() {
    lastHello = now();
    transport.send(MAIN_TOPIC, { t: "hello", v: PROTOCOL_VERSION, name });
  }

  function onHost(raw: unknown, from: string) {
    const message = parseHostMessage(raw);
    if (!message || status === "closed") return;
    if (hostId === null) {
      const answersUs = (message.t === "welcome" || message.t === "reject") && message.to === transport.id;
      if (!answersUs) return;
      hostId = from;
    } else if (from !== hostId) return;
    lastHeardHost = now();
    switch (message.t) {
      case "welcome":
        if (message.to !== transport.id) return;
        pid = message.pid;
        seat = message.seat;
        if (status === "joining") {
          stopRetry();
          status = "lobby";
          void transport.join([inputTopic(seat)]).then(() => settleJoin?.resolve(), (error: unknown) => settleJoin?.reject(error instanceof Error ? error : new Error("Could not join the room")));
        }
        return;
      case "reject":
        if (message.to !== transport.id) return;
        close(message.reason);
        return;
      case "roster":
        roster = message.players;
        if (message.phase === "lobby" && (status === "playing" || status === "ended")) {
          status = "lobby";
          playerId = null;
          state = null;
          snapshots = 0;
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
          snapshots = 0;
          lastSent = null;
          wanted = NO_INPUT;
          status = "lobby";
        }
        seed = message.seed;
        playerId = mine.playerId;
        if (status === "lobby") status = "playing";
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
        snapshots += 1;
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
    const message: InputMessage = { t: "input", seq, input: wanted };
    transport.send(inputTopic(seat), message);
    lastSentAt = time;
    // The one-press buttons went out with this message; they must not go out again.
    firedSince = false;
    usedSince = false;
    wanted = releasePresses(wanted);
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
      // Left while the channel was still connecting.
      if (closeReason) throw new Error(closeReason);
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
      wanted = keepPresses({ ...input, fire: input.fire || firedSince, interact: input.interact || usedSince }, wanted);
      sendInput(false);
    },
    tick() {
      if (status === "closed") return;
      const time = now();
      if ((status === "lobby" || status === "ended") && time - lastHello >= HELLO_EVERY_MS * 2) hello();
      if (status === "playing") sendInput(false);
      const patience = status === "playing" && snapshots < 2 ? HOST_LOADING_MS : HOST_SILENCE_MS;
      if ((status === "lobby" || status === "playing" || status === "ended") && time - lastHeardHost > patience) close("host-silent");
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
      if (status !== "joining") transport.send(MAIN_TOPIC, { t: "leave" });
      close("left");
    },
  };
}
