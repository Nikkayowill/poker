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
import { STACKACRES_CROPS, type StackAcresStock } from "./catalogue";
import { STARTER_CARROT_COUNT, STARTER_SEED_CROP } from "./starter-seeds";
import {
  MACHINE_PROCESSED_ITEMS,
  machineItemSellPrice,
  type MachineItemId,
} from "./machine-items";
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

/**
 * The truck is a conversion point between the two economies, not a second
 * wallet. Loading spends goods already produced on the farm. Leaving pays
 * Gold into the shared StackChips purse. Nothing loaded asks for Gold.
 */
export const SUPPLY_TRUCK_ECONOMY = {
  loadGoldCost: 0,
  loadCurrency: "farm-resources",
  payoutCurrency: "gold",
} as const;

export type SupplyResourceKind = "crop" | "animal-good" | "material" | "processed-good";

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

/* ------------------------------------------------------------------ */
/* The manifest                                                        */
/* ------------------------------------------------------------------ */

/** What a farm has, as far as the manifest cares. */
export interface BusFacts {
  readonly stocks: readonly StackAcresStock[];
  readonly machines: readonly MachineKind[];
  /** The farmer has taken game in the Deep Woods, so the town may ask for it. */
  readonly hunts?: boolean;
}

interface Candidate {
  readonly item: MachineItemId;
  readonly kind: SupplyResourceKind;
  readonly base: number;
  readonly can: (facts: BusFacts) => boolean;
}

/**
 * The town asks for a useful mix rather than repeating one crop forever. Each
 * lane has a different scale because a truckload of grain is not the same
 * order as a crate of eggs or a finished machine good.
 */
const CANDIDATES: readonly Candidate[] = [
  ...STACKACRES_CROPS.map((item) => ({ item, kind: "crop" as const, base: item === "wheat" ? 24 : 12, can: (f: BusFacts) => f.stocks.includes(item) })),
  { item: "eggs", kind: "animal-good", base: 8, can: (f) => f.stocks.includes("hen") },
  // `pig` is the legacy stored id for the Sheep Pen. See catalogue.ts; it is
  // deliberately not renamed here because that would be a data migration.
  { item: "wool", kind: "animal-good", base: 6, can: (f) => f.stocks.includes("pig") },
  { item: "milk", kind: "animal-good", base: 6, can: (f) => f.stocks.includes("cattle") },
  // Game from the Deep Woods. Small bases: a hunter takes a few big animals a game week at most (./hunting-tags.ts).
  { item: "meat", kind: "animal-good", base: 3, can: (f) => f.hunts === true },
  { item: "prime_venison", kind: "animal-good", base: 2, can: (f) => f.hunts === true },
  { item: "pelt", kind: "material", base: 2, can: (f) => f.hunts === true },
  { item: "wood", kind: "material", base: 18, can: () => true },
  { item: "stone", kind: "material", base: 12, can: () => true },
  ...MACHINE_PROCESSED_ITEMS.map((item) => ({
    item,
    kind: "processed-good" as const,
    base: 4,
    can: (f: BusFacts) => canMakeItem(item, f),
  })),
];

/**
 * A machine alone is not enough to make a fair order. Walk a recipe back to
 * its ingredients so Cake cannot appear until the farm has an Oven, Mill,
 * Dairy, Hen and Cattle, for example. `stocks` means the player has planted
 * or bought that producer at least once; the truck does not require the
 * player to be holding the finished item when the order is drawn.
 */
function canMakeItem(item: MachineItemId, facts: BusFacts, seen: ReadonlySet<string> = new Set()): boolean {
  if (seen.has(item)) return false;
  const next = new Set(seen).add(item);
  if (item === "wood" || item === "stone") return true;
  if ((STACKACRES_CROPS as readonly string[]).includes(item)) return facts.stocks.includes(item as StackAcresStock);
  if (item === "eggs") return facts.stocks.includes("hen");
  if (item === "wool") return facts.stocks.includes("pig");
  if (item === "milk") return facts.stocks.includes("cattle");
  if (item === "meat" || item === "prime_venison" || item === "pelt") return facts.hunts === true;
  const recipe = Object.values(RECIPE_CATALOGUE).find((entry) => entry.output.item === item);
  return Boolean(recipe && facts.machines.includes(recipe.machine) && recipe.inputs.every((input) => canMakeItem(input.item, facts, next)));
}

/** A bigger farm is asked for more: one step for every eight things growing on it, up to this. */
const MAX_TIER = 6;

export function busTier(plots: number): number {
  return Math.min(MAX_TIER, Math.max(1, Math.ceil(plots / 8)));
}

/** The resource track a line belongs to. Used by the truck sheet and tests. */
export function supplyResourceKind(item: MachineItemId): SupplyResourceKind {
  return CANDIDATES.find((candidate) => candidate.item === item)?.kind ?? "crop";
}

/**
 * The manifest for one bus: one crop, one animal good when the farm has one,
 * then a third slot rotating between a material and a processed good when
 * either is available. The list is deterministic from the player and cycle,
 * so the server and browser agree, but it is stored when first drawn: buying
 * a hen midday cannot change an order already posted by the town.
 */
export function drawManifest(profileId: string, cycle: number, facts: BusFacts, plots: number): BusLine[] {
  const tier = busTier(plots);
  const random = mulberry32(hashString(`${profileId}:bus:${cycle}`));
  const available = CANDIDATES.filter((candidate) => candidate.can(facts));
  // A new farm gets the crop Ray actually hands it. This preserves a useful
  // first contract without asking for a crop the opening farm cannot yet
  // harvest. The starter quantity is deliberately not tier-scaled.
  if (available.length === 2 && available.every((candidate) => candidate.kind === "material")) {
    return [{ item: STARTER_SEED_CROP, quantity: STARTER_CARROT_COUNT }];
  }
  const chosen: Candidate[] = [];
  const choose = (candidates: readonly Candidate[]): Candidate | undefined => {
    if (candidates.length === 0) return undefined;
    const selected = candidates[Math.floor(random() * candidates.length)];
    chosen.push(selected);
    return selected;
  };
  choose(available.filter((candidate) => candidate.kind === "crop"));
  choose(available.filter((candidate) => candidate.kind === "animal-good"));
  // Materials used to occupy this slot unconditionally, making processed
  // goods unreachable. They now share the third slot and rotate fairly.
  choose(available.filter((candidate) => candidate.kind === "material" || candidate.kind === "processed-good"));
  // Farms with no crop or animal producer can still receive up to three
  // sensible orders as they unlock machines/materials.
  while (chosen.length < 3) {
    const remaining = available.filter((candidate) => !chosen.includes(candidate));
    if (!choose(remaining)) break;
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
