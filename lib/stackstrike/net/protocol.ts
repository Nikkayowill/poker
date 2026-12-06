import { MAX_PLAYERS, NO_INPUT } from "../sim";
import type { PlayerInput } from "../types";

/**
 * What the host and its guests say to each other.
 *
 * The host's browser runs the game. A guest only sends what its player is doing and draws what the host
 * sends back, so a guest cannot give itself points or health.
 *
 * The channels are public and nothing signs a message, so the room code is the only lock. Someone who is in the
 * room can pose as the host or as another guest. That is fine for friends sharing a code; strangers would need
 * private channels with real accounts.
 *
 * Everything crosses Supabase Realtime, whose message limit is shared by the whole project and counts every
 * message sent and every copy delivered. So the host sends one snapshot to everyone, and each guest sends its
 * inputs on a channel of its own that only the host listens to, which keeps a four-player room near 150
 * messages a second instead of 240.
 */

export const PROTOCOL_VERSION = 1;

/** Snapshots go out this often. The sim itself runs at 60 steps a second. */
export const SNAPSHOT_HZ = 15;
/** A guest sends its input at most this often, and when nothing has changed, once in a while to say it is there. */
export const INPUT_HZ = 15;
export const INPUT_KEEPALIVE_MS = 500;
/** A guest hears nothing from the host for this long and tells the player the host is gone. */
export const HOST_SILENCE_MS = 6000;
/** The host hears nothing from a guest for this long and stops reading its last input. */
export const GUEST_SILENCE_MS = 3000;

export const MAIN_TOPIC = "main";
/** Seats 1 to 3 are guests. Seat 0 is the host. */
export function inputTopic(seat: number): string {
  return `in:${seat}`;
}
export const GUEST_SEATS: readonly number[] = Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => i + 1);

export type Phase = "lobby" | "playing" | "ended";
export type RejectReason = "full" | "started" | "version";
export type ByeReason = "host-left" | "closed";

export interface RosterEntry {
  /** Public id for the person. Not a secret: everyone sees it. */
  pid: string;
  seat: number;
  name: string;
}

/** A person's place in the run, once it has started. */
export interface Seating {
  pid: string;
  /** Index into `SimState.players`. */
  playerId: number;
}

export type HostMessage =
  | { t: "roster"; phase: Phase; players: RosterEntry[] }
  | { t: "welcome"; to: string; pid: string; seat: number }
  | { t: "reject"; to: string; reason: RejectReason }
  | { t: "start"; seed: number; seating: Seating[] }
  | { t: "snap"; n: number; body: unknown; events: unknown[] }
  | { t: "bye"; reason: ByeReason };

export type GuestMessage =
  | { t: "hello"; v: number; clientId: string; name: string }
  | { t: "leave"; clientId: string };

export interface InputMessage {
  t: "input";
  clientId: string;
  seq: number;
  input: PlayerInput;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function text(value: unknown, max: number): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= max ? value : null;
}

export function cleanName(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const name = raw.replace(/[^\p{L}\p{N} _'.-]/gu, "").trim().slice(0, 16);
  return name.length > 0 ? name : fallback;
}

/** An input from the network, made safe to hand to the sim. Null when it is not an input at all. */
export function sanitizeInput(raw: unknown): PlayerInput | null {
  if (!isRecord(raw)) return null;
  const move = isRecord(raw.move) ? raw.move : null;
  const x = move ? finite(move.x) : null;
  const y = move ? finite(move.y) : null;
  const aim = finite(raw.aim);
  if (x === null || y === null || aim === null) return null;
  const select = finite(raw.selectWeapon);
  return {
    ...NO_INPUT,
    move: { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) },
    aim: ((aim % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2),
    fire: raw.fire === true,
    reload: raw.reload === true,
    interact: raw.interact === true,
    melee: raw.melee === true,
    grenade: raw.grenade === true,
    selectWeapon: select !== null && Number.isInteger(select) && select >= 0 && select < 8 ? select : null,
  };
}

export function parseGuestMessage(raw: unknown): GuestMessage | null {
  if (!isRecord(raw)) return null;
  const clientId = text(raw.clientId, 64);
  if (!clientId) return null;
  if (raw.t === "hello") {
    const v = finite(raw.v);
    if (v === null) return null;
    return { t: "hello", v, clientId, name: cleanName(raw.name, "Player") };
  }
  if (raw.t === "leave") return { t: "leave", clientId };
  return null;
}

export function parseInputMessage(raw: unknown): InputMessage | null {
  if (!isRecord(raw) || raw.t !== "input") return null;
  const clientId = text(raw.clientId, 64);
  const seq = finite(raw.seq);
  const input = sanitizeInput(raw.input);
  if (!clientId || seq === null || !input) return null;
  return { t: "input", clientId, seq, input };
}

const PHASES: readonly string[] = ["lobby", "playing", "ended"];
const REJECTS: readonly string[] = ["full", "started", "version"];

function parseRoster(raw: unknown): RosterEntry[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_PLAYERS) return null;
  const players: RosterEntry[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) return null;
    const pid = text(entry.pid, 32);
    const seat = finite(entry.seat);
    const name = text(entry.name, 32);
    if (!pid || seat === null || !name) return null;
    players.push({ pid, seat, name });
  }
  return players;
}

/** What a guest reads off the main channel. A message that does not fit is dropped, not guessed at. */
export function parseHostMessage(raw: unknown): HostMessage | null {
  if (!isRecord(raw)) return null;
  switch (raw.t) {
    case "roster": {
      const players = parseRoster(raw.players);
      if (!players || typeof raw.phase !== "string" || !PHASES.includes(raw.phase)) return null;
      return { t: "roster", phase: raw.phase as Phase, players };
    }
    case "welcome": {
      const to = text(raw.to, 64);
      const pid = text(raw.pid, 32);
      const seat = finite(raw.seat);
      if (!to || !pid || seat === null) return null;
      return { t: "welcome", to, pid, seat };
    }
    case "reject": {
      const to = text(raw.to, 64);
      if (!to || typeof raw.reason !== "string" || !REJECTS.includes(raw.reason)) return null;
      return { t: "reject", to, reason: raw.reason as RejectReason };
    }
    case "start": {
      const seed = finite(raw.seed);
      if (seed === null || !Array.isArray(raw.seating) || raw.seating.length > MAX_PLAYERS) return null;
      const seating: Seating[] = [];
      for (const entry of raw.seating) {
        if (!isRecord(entry)) return null;
        const pid = text(entry.pid, 32);
        const playerId = finite(entry.playerId);
        if (!pid || playerId === null) return null;
        seating.push({ pid, playerId });
      }
      return { t: "start", seed, seating };
    }
    case "snap": {
      const n = finite(raw.n);
      if (n === null || !Array.isArray(raw.events)) return null;
      return { t: "snap", n, body: raw.body, events: raw.events };
    }
    case "bye":
      return raw.reason === "host-left" || raw.reason === "closed" ? { t: "bye", reason: raw.reason } : null;
    default:
      return null;
  }
}
