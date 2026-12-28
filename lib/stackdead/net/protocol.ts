import { MAX_PLAYERS, NO_INPUT } from "../sim";
import type { PlayerInput } from "../types";

/**
 * The host's browser runs the game; a guest only sends its input, so it cannot give itself points or health.
 * The channels are public and nothing signs a message: the room code is the only lock, and anyone in the room
 * can pose as anyone else. Realtime's message limit counts every copy delivered, so each guest sends input on a
 * channel only the host hears (about 150 messages a second for four players instead of 240).
 */

export const PROTOCOL_VERSION = 1;

export const SNAPSHOT_HZ = 15;
export const INPUT_HZ = 15;
export const INPUT_KEEPALIVE_MS = 500;
export const HOST_SILENCE_MS = 6000;
/** A host sends one snapshot at the start, then nothing until its game has loaded, which a slow phone takes a while over. */
export const HOST_LOADING_MS = 30_000;
export const GUEST_SILENCE_MS = 3000;

export const MAIN_TOPIC = "main";
export function inputTopic(seat: number): string {
  return `in:${seat}`;
}
export const GUEST_SEATS: readonly number[] = Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => i + 1);

/** A number this far behind the last one seen is not a late message. */
const LATE_WINDOW = 150;

/**
 * Whether a numbered message (an input or a snapshot) is worth reading after `last`. A slightly old one is
 * dropped. A very old one is read: it means `last` came from a forged message with a huge number, and
 * believing it would ignore the real sender for the rest of the run.
 */
export function isNewer(number: number, last: number): boolean {
  return number > last || last - number > LATE_WINDOW;
}

export type Phase = "lobby" | "playing" | "ended";
export type RejectReason = "full" | "started" | "version";
export type ByeReason = "host-left" | "closed";

export interface RosterEntry {
  /** Public: everyone in the room sees it. */
  pid: string;
  seat: number;
  name: string;
}

export interface Seating {
  pid: string;
  playerId: number;
}

export type HostMessage =
  | { t: "roster"; phase: Phase; players: RosterEntry[] }
  | { t: "welcome"; to: string; pid: string; seat: number }
  | { t: "reject"; to: string; reason: RejectReason }
  | { t: "start"; seed: number; seating: Seating[] }
  | { t: "snap"; n: number; body: unknown; events: unknown[] }
  | { t: "bye"; reason: ByeReason };

type GuestMessage =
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

/** A player number, or a seat in the room: 0 (the host) up to the last guest seat. */
function place(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < MAX_PLAYERS ? value : null;
}

function text(value: unknown, max: number): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= max ? value : null;
}

export function cleanName(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const name = raw.replace(/[^\p{L}\p{N} _'.-]/gu, "").trim().slice(0, 16);
  return name.length > 0 ? name : fallback;
}

/** The same input with the one-press buttons let go, so a repeat does not press them again. */
export function releasePresses(input: PlayerInput): PlayerInput {
  return { ...input, reload: false, melee: false, grenade: false, selectWeapon: null };
}

/** `next`, still carrying any one-press button from `unseen` that nothing has acted on yet. */
export function keepPresses(next: PlayerInput, unseen: PlayerInput): PlayerInput {
  return {
    ...next,
    reload: next.reload || unseen.reload,
    melee: next.melee || unseen.melee,
    grenade: next.grenade || unseen.grenade,
    selectWeapon: next.selectWeapon ?? unseen.selectWeapon,
  };
}

/** Untrusted network input, made safe for the sim. Null when it is not an input at all. */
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
    const seat = place(entry.seat);
    if (!pid || seat === null) return null;
    players.push({ pid, seat, name: cleanName(entry.name, "Player") });
  }
  return players;
}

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
      // The seat names the channel the guest then joins, so it must be one a guest can have.
      const seat = place(raw.seat);
      if (!to || !pid || seat === null || !GUEST_SEATS.includes(seat)) return null;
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
        const playerId = place(entry.playerId);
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
