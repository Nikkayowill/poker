/**
 * The supply bus: the town's shipment, and the reason the farm is there.
 *
 * Every third game day a bus pulls in at the market square in the morning and leaves in the evening. It carries a
 * manifest the town needs, drawn from what this farm can make. Whatever is on the farm is loaded onto it before
 * it leaves; a full bus keeps the town stocked, a short one leaves the shelves bare until the next.
 *
 * WHERE GOLD ENTERS AND LEAVES. Loading takes goods out of the barn and pays nothing. When the bus leaves, what
 * was loaded is paid at its ordinary sell price whether the bus was full or not, so nothing a player puts on the
 * bus is ever worth less than selling it. A FULL bus adds a bonus of a quarter of the manifest's sell price (the
 * same premium a town contract pays, ./contracts.ts) and Town Influence. A short bus loses only that bonus. No
 * Gold is ever taken from the wallet, and there is no timer to buy off: the only thing between a player and a full
 * bus is what the farm grew.
 *
 * Everything here is pure and takes the game day and hour as arguments (./clock.ts); the server owns the clock.
 */

import { hashString, mulberry32 } from "@/lib/seeded-random";
import type { StackAcresStock } from "./catalogue";
import { machineItemSellPrice, type MachineItemId } from "./machine-items";
import type { MachineKind } from "./machines";
import { RECIPE_CATALOGUE } from "./recipes";

/** A bus every this many game days. */
export const BUS_EVERY_DAYS = 3;
/** The game hours it pulls in and leaves. */
export const BUS_ARRIVES_HOUR = 7;
export const BUS_LEAVES_HOUR = 18;
/** The bonus for a full bus, as a share of the manifest's sell price. */
export const BUS_BONUS_SHARE = 0.25;
/** Influence for each line on a full bus. */
export const BUS_INFLUENCE_PER_LINE = 15;

export interface BusLine {
  readonly item: MachineItemId;
  readonly quantity: number;
}

export type BusStatus = "open" | "full" | "short";

/** One bus as it is stored: what was asked, what has been loaded, and how it ended. */
export interface StoredBus {
  readonly manifest: readonly BusLine[];
  /** Units loaded so far, by item. */
  readonly loaded: Readonly<Record<string, number>>;
  readonly status: BusStatus;
  /** Gold paid when it left, once it has. */
  readonly paid: number;
}

/* ------------------------------------------------------------------ */
/* The calendar                                                        */
/* ------------------------------------------------------------------ */

export type BusPhase =
  /** The bus is not here yet; `daysAway` whole game days until the morning it comes. */
  | { readonly kind: "coming"; readonly cycle: number; readonly daysAway: number }
  /** It is the bus's day, and it has not pulled in yet. */
  | { readonly kind: "due"; readonly cycle: number }
  /** It is at the market square, loading. */
  | { readonly kind: "here"; readonly cycle: number };

/** The bus the player is working towards: today's if it has not left, otherwise the next one. */
export function busPhaseAt(gameDay: number, hour: number): BusPhase {
  let busDay = Math.ceil(gameDay / BUS_EVERY_DAYS) * BUS_EVERY_DAYS;
  if (busDay === gameDay && hour >= BUS_LEAVES_HOUR) busDay += BUS_EVERY_DAYS;
  const cycle = busDay / BUS_EVERY_DAYS;
  if (busDay > gameDay) return { kind: "coming", cycle, daysAway: busDay - gameDay };
  return hour < BUS_ARRIVES_HOUR ? { kind: "due", cycle } : { kind: "here", cycle };
}

/** Whether a cycle's bus has left, at this game day and hour. */
export function busHasLeft(cycle: number, gameDay: number, hour: number): boolean {
  const busDay = cycle * BUS_EVERY_DAYS;
  return gameDay > busDay || (gameDay === busDay && hour >= BUS_LEAVES_HOUR);
}

/** Game hours left before it leaves, or 0 when it is not here. */
export function busHoursLeft(phase: BusPhase, hour: number): number {
  return phase.kind === "here" ? Math.max(0, BUS_LEAVES_HOUR - hour) : 0;
}

/* ------------------------------------------------------------------ */
/* The manifest                                                        */
/* ------------------------------------------------------------------ */

/** What a farm has, as far as the manifest cares. */
export interface BusFacts {
  readonly stocks: readonly StackAcresStock[];
  readonly machines: readonly MachineKind[];
}

interface Candidate {
  readonly item: MachineItemId;
  readonly base: number;
  readonly can: (facts: BusFacts) => boolean;
}

/** Wheat for everyone; the rest as the farm grows into them. */
const CANDIDATES: readonly Candidate[] = [
  { item: "wheat", base: 24, can: () => true },
  { item: "flour", base: 6, can: (f) => f.machines.includes(RECIPE_CATALOGUE.flour.machine) },
  { item: "eggs", base: 12, can: (f) => f.stocks.includes("hen") },
  { item: "milk", base: 6, can: (f) => f.stocks.includes("cattle") },
];

/** A bigger farm is asked for more: one step for every eight things growing on it, up to this. */
const MAX_TIER = 6;

export function busTier(plots: number): number {
  return Math.min(MAX_TIER, Math.max(1, Math.ceil(plots / 8)));
}

/**
 * The manifest for one bus: wheat always, and up to two more of what the farm makes. Deterministic from the
 * player and the cycle, so the server and the browser agree, but it is stored when first drawn: a farm that
 * buys a hen midday should not have the list change under it.
 */
export function drawManifest(profileId: string, cycle: number, facts: BusFacts, plots: number): BusLine[] {
  const tier = busTier(plots);
  const [first, ...rest] = CANDIDATES.filter((candidate) => candidate.can(facts));
  const random = mulberry32(hashString(`${profileId}:bus:${cycle}`));
  const extras = [...rest];
  const chosen = [first];
  for (let i = 0; i < 2 && extras.length > 0; i += 1) {
    chosen.push(extras.splice(Math.floor(random() * extras.length), 1)[0]);
  }
  return chosen.map((candidate) => ({ item: candidate.item, quantity: candidate.base * tier }));
}

/* ------------------------------------------------------------------ */
/* Loading and leaving                                                 */
/* ------------------------------------------------------------------ */

export function loadedOf(bus: Pick<StoredBus, "loaded">, item: MachineItemId): number {
  return bus.loaded[item] ?? 0;
}

/** How many more of `item` the bus will take. */
export function roomFor(bus: Pick<StoredBus, "manifest" | "loaded">, item: MachineItemId): number {
  const line = bus.manifest.find((entry) => entry.item === item);
  return line ? Math.max(0, line.quantity - loadedOf(bus, item)) : 0;
}

export function busFull(bus: Pick<StoredBus, "manifest" | "loaded">): boolean {
  return bus.manifest.every((line) => loadedOf(bus, line.item) >= line.quantity);
}

/** Sell price of everything on the manifest. */
export function manifestValue(manifest: readonly BusLine[]): number {
  return manifest.reduce((sum, line) => sum + machineItemSellPrice(line.item) * line.quantity, 0);
}

/** What leaving pays: the loaded goods at their sell price, plus the bonus and Influence when the bus is full. */
export function departure(bus: Pick<StoredBus, "manifest" | "loaded">): { status: "full" | "short"; gold: number; influence: number } {
  const loadedValue = bus.manifest.reduce((sum, line) => sum + machineItemSellPrice(line.item) * Math.min(line.quantity, loadedOf(bus, line.item)), 0);
  if (!busFull(bus)) return { status: "short", gold: loadedValue, influence: 0 };
  return {
    status: "full",
    gold: loadedValue + Math.floor(manifestValue(bus.manifest) * BUS_BONUS_SHARE),
    influence: BUS_INFLUENCE_PER_LINE * bus.manifest.length,
  };
}

export function freshBus(manifest: readonly BusLine[]): StoredBus {
  return { manifest, loaded: {}, status: "open", paid: 0 };
}

/** Whether the town's shelves are bare: the last bus to leave left short. */
export function shelvesBare(lastLeft: Pick<StoredBus, "status"> | null): boolean {
  return lastLeft?.status === "short";
}

/* ------------------------------------------------------------------ */
/* The view                                                            */
/* ------------------------------------------------------------------ */

export interface SupplyBusLineView {
  readonly item: MachineItemId;
  readonly need: number;
  readonly loaded: number;
  /** In the barn right now, so the sheet can say how much is ready to go. */
  readonly held: number;
}

/** What the browser is sent: the bus being worked towards, how the last one left, and whether the shelves are bare. */
export interface StackAcresSupplyBusView {
  readonly cycle: number;
  readonly lines: readonly SupplyBusLineView[];
  /** Every line is loaded. */
  readonly full: boolean;
  /** An earlier bus has left and is waiting to be sent off (the client asks for it). */
  readonly unsettled: boolean;
  /** How the last bus to leave went, or null before the first. */
  readonly last: { readonly status: "full" | "short"; readonly paid: number } | null;
  readonly bareShelves: boolean;
}
