/** The supply bus: the town's shipment, and the reason the farm is there. */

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

export const BUS_EVERY_DAYS = 3;
export const BUS_ARRIVES_HOUR = 7;
export const BUS_LEAVES_HOUR = 18;
/** Where it is loaded. In town it is only unloaded. */
export const TRUCK_WHERE = "The Homestead, by the road to the Far Field";
export const BUS_BONUS_SHARE = 0.25;
const BUS_INFLUENCE_PER_LINE = 15;

type SupplyResourceKind = "crop" | "animal-good" | "material" | "processed-good";

export interface BusLine {
  readonly item: MachineItemId;
  readonly quantity: number;
}

export type BusStatus = "open" | "full" | "short";

export interface StoredBus {
  readonly manifest: readonly BusLine[];
  readonly loaded: Readonly<Record<string, number>>;
  readonly status: BusStatus;
  readonly paid: number;
}

export type BusPhase =
  | { readonly kind: "coming"; readonly cycle: number; readonly daysAway: number }
  | { readonly kind: "due"; readonly cycle: number }
  | { readonly kind: "here"; readonly cycle: number };

export function busPhaseAt(gameDay: number, hour: number): BusPhase {
  let busDay = Math.ceil(gameDay / BUS_EVERY_DAYS) * BUS_EVERY_DAYS;
  if (busDay === gameDay && hour >= BUS_LEAVES_HOUR) busDay += BUS_EVERY_DAYS;
  const cycle = busDay / BUS_EVERY_DAYS;
  if (busDay > gameDay) return { kind: "coming", cycle, daysAway: busDay - gameDay };
  return hour < BUS_ARRIVES_HOUR ? { kind: "due", cycle } : { kind: "here", cycle };
}

export function busHasLeft(cycle: number, gameDay: number, hour: number): boolean {
  const busDay = cycle * BUS_EVERY_DAYS;
  return gameDay > busDay || (gameDay === busDay && hour >= BUS_LEAVES_HOUR);
}

export interface BusFacts {
  readonly stocks: readonly StackAcresStock[];
  readonly machines: readonly MachineKind[];
  readonly hunts?: boolean;
}

interface Candidate {
  readonly item: MachineItemId;
  readonly kind: SupplyResourceKind;
  readonly base: number;
  readonly can: (facts: BusFacts) => boolean;
}

const CANDIDATES: readonly Candidate[] = [
  ...STACKACRES_CROPS.map((item) => ({ item, kind: "crop" as const, base: item === "wheat" ? 24 : 12, can: (f: BusFacts) => f.stocks.includes(item) })),
  { item: "eggs", kind: "animal-good", base: 8, can: (f) => f.stocks.includes("hen") },
  // `pig` is the legacy stored id for sheep.
  { item: "wool", kind: "animal-good", base: 6, can: (f) => f.stocks.includes("pig") },
  { item: "milk", kind: "animal-good", base: 6, can: (f) => f.stocks.includes("cattle") },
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

const MAX_TIER = 6;

export function busTier(plots: number): number {
  return Math.min(MAX_TIER, Math.max(1, Math.ceil(plots / 8)));
}

/**
 * Deterministic from the player and cycle, but stored when first drawn: buying a hen midday cannot change an order
 * already posted.
 */
export function drawManifest(profileId: string, cycle: number, facts: BusFacts, plots: number): BusLine[] {
  const tier = busTier(plots);
  const random = mulberry32(hashString(`${profileId}:bus:${cycle}`));
  const available = CANDIDATES.filter((candidate) => candidate.can(facts));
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
  choose(available.filter((candidate) => candidate.kind === "material" || candidate.kind === "processed-good"));
  while (chosen.length < 3) {
    const remaining = available.filter((candidate) => !chosen.includes(candidate));
    if (!choose(remaining)) break;
  }
  return chosen.map((candidate) => ({ item: candidate.item, quantity: candidate.base * tier }));
}

export function loadedOf(bus: Pick<StoredBus, "loaded">, item: MachineItemId): number {
  return bus.loaded[item] ?? 0;
}

export function roomFor(bus: Pick<StoredBus, "manifest" | "loaded">, item: MachineItemId): number {
  const line = bus.manifest.find((entry) => entry.item === item);
  return line ? Math.max(0, line.quantity - loadedOf(bus, item)) : 0;
}

export function busFull(bus: Pick<StoredBus, "manifest" | "loaded">): boolean {
  return bus.manifest.every((line) => loadedOf(bus, line.item) >= line.quantity);
}

export function manifestValue(manifest: readonly BusLine[]): number {
  return manifest.reduce((sum, line) => sum + machineItemSellPrice(line.item) * line.quantity, 0);
}

export function departure(bus: Pick<StoredBus, "manifest" | "loaded">): { status: "full" | "short"; gold: number; influence: number } {
  const loadedValue = bus.manifest.reduce((sum, line) => sum + machineItemSellPrice(line.item) * Math.min(line.quantity, loadedOf(bus, line.item)), 0);
  if (!busFull(bus)) return { status: "short", gold: loadedValue, influence: 0 };
  return {
    status: "full",
    gold: loadedValue + Math.floor(manifestValue(bus.manifest) * BUS_BONUS_SHARE),
    influence: BUS_INFLUENCE_PER_LINE * bus.manifest.length,
  };
}

/** What the truck pays as it is loaded now, and what filling it adds. A short one pays the goods alone. */
export function truckPayLine(bus: Pick<StoredBus, "manifest" | "loaded">): string {
  const say = (n: number) => n.toLocaleString("en-US");
  const now = departure(bus);
  if (now.status === "full") return `It pays ${say(now.gold)} Gold and ${now.influence} Influence.`;
  const full = departure({ manifest: bus.manifest, loaded: Object.fromEntries(bus.manifest.map((line) => [line.item, line.quantity])) });
  const extra = full.gold - manifestValue(bus.manifest);
  return `What is on it now pays ${say(now.gold)} Gold. A full load pays ${say(full.gold)} Gold and ${full.influence} Influence. That includes a bonus of ${say(extra)} for filling it.`;
}

export function freshBus(manifest: readonly BusLine[]): StoredBus {
  return { manifest, loaded: {}, status: "open", paid: 0 };
}

export function shelvesBare(lastLeft: Pick<StoredBus, "status"> | null): boolean {
  return lastLeft?.status === "short";
}

interface SupplyBusLineView {
  readonly item: MachineItemId;
  readonly need: number;
  readonly loaded: number;
  readonly held: number;
}

export interface StackAcresSupplyBusView {
  readonly cycle: number;
  readonly lines: readonly SupplyBusLineView[];
  readonly full: boolean;
  readonly unsettled: boolean;
  readonly last: { readonly status: "full" | "short"; readonly paid: number } | null;
  readonly bareShelves: boolean;
}
