/** Processing buildings. They touch Gold only at placement, which is a pure sink. */

import { canStartRecipe, recipesForMachine, type RecipeId } from "./recipes";
import type { StackAcresInventory } from "./inventory";
import { siloFeedsLeft } from "./feed-silo";
import type { MaterialCost } from "./machine-items";
import { stackacresExchangeDay } from "./exchange";

export const MACHINE_KINDS = ["mill", "dairy", "loom", "vat", "oven", "stew_pot", "counter", "feed_silo", "cellar", "farm_kitchen", "smelter", "barn"] as const;
export type MachineKind = (typeof MACHINE_KINDS)[number];

export function isMachineKind(value: string): value is MachineKind {
  return (MACHINE_KINDS as readonly string[]).includes(value);
}

export const RETIRED_MACHINE_KINDS = ["vat", "cellar", "farm_kitchen", "smelter"] as const satisfies readonly MachineKind[];

export const AUTO_START_MACHINES = ["mill"] as const satisfies readonly MachineKind[];

export function isRetiredMachine(kind: MachineKind): boolean {
  return (RETIRED_MACHINE_KINDS as readonly string[]).includes(kind);
}

export type MachineMaterialCost = MaterialCost;

export interface MachineDef {
  label: string;
  placeCost: number;
  materials?: readonly MachineMaterialCost[];
}

export const MACHINE_CATALOGUE: Readonly<Record<MachineKind, MachineDef>> = {
  // Wood-gated, alongside Gold:
  mill: { label: "Feed Grinder", placeCost: 200, materials: [{ item: "wood", quantity: 15 }] },
  dairy: { label: "Cream Separator", placeCost: 700 },
  loom: { label: "Loom", placeCost: 350, materials: [{ item: "wood", quantity: 25 }] },
  vat: { label: "Fermenting Vat", placeCost: 1_200 },
  oven: { label: "Oven", placeCost: 500 },
  stew_pot: { label: "Stew Pot", placeCost: 1_500 },
  counter: { label: "Kitchen Counter", placeCost: 800 },
  feed_silo: { label: "Feed Silo", placeCost: 12_000, materials: [{ item: "stone", quantity: 20 }] },
  cellar: { label: "Preserves Cellar", placeCost: 25_000, materials: [{ item: "stone", quantity: 30 }] },
  farm_kitchen: { label: "Farm Kitchen", placeCost: 60_000 },
  smelter: { label: "Smelter", placeCost: 3_000, materials: [{ item: "stone", quantity: 25 }] },
  barn: { label: "Barn", placeCost: 18_000, materials: [{ item: "wood", quantity: 40 }] },
};

/** Kept in step by hand with `homestead_machines_enforce_cap`. */
export const MACHINE_CAP = 12;

export type MachineStatus = "idle" | "working";

export interface StackAcresMachineRow {
  id: string;
  kind: MachineKind;
  status: MachineStatus;
  startedAt: string | null;
  readyAt: string | null;
  recipeId: RecipeId | null;
  unitsProcessing: number;
  autoFeedDay: string | null;
  autoFeeds: number;
  standingRecipe: RecipeId | null;
  kitchenSince: string | null;
  version: number;
}

export function canStartMachine(inventory: StackAcresInventory, kind: MachineKind): boolean {
  return recipesForMachine(kind).some((recipe) => canStartRecipe(inventory, recipe));
}

export function isMachineDone(
  row: Pick<StackAcresMachineRow, "status" | "readyAt">,
  now: Date,
): boolean {
  if (row.status !== "working" || !row.readyAt) return false;
  const ready = Date.parse(row.readyAt);
  return Number.isFinite(ready) && ready <= now.getTime();
}

export function machineProgress(
  row: Pick<StackAcresMachineRow, "status" | "startedAt" | "readyAt">,
  now: Date,
): number | null {
  if (row.status !== "working" || !row.startedAt || !row.readyAt) return null;
  const started = Date.parse(row.startedAt);
  const ready = Date.parse(row.readyAt);
  if (!Number.isFinite(started) || !Number.isFinite(ready) || ready <= started) return 1;
  return Math.min(1, Math.max(0, (now.getTime() - started) / (ready - started)));
}

export interface StackAcresMachineSnapshot {
  id: string;
  kind: MachineKind;
  status: MachineStatus;
  startedAt: string | null;
  readyAt: string | null;
  recipeId: RecipeId | null;
  unitsProcessing: number;
  done: boolean;
  progress: number | null;
  autoFeedsLeft: number | null;
  standingRecipe: RecipeId | null;
  kitchenSince: string | null;
}

export function toMachineSnapshot(row: StackAcresMachineRow, now: Date): StackAcresMachineSnapshot {
  return {
    autoFeedsLeft: row.kind === "feed_silo" ? siloFeedsLeft(row, stackacresExchangeDay(now)) : null,
    standingRecipe: row.kind === "farm_kitchen" ? row.standingRecipe : null,
    kitchenSince: row.kind === "farm_kitchen" ? row.kitchenSince : null,
    id: row.id,
    kind: row.kind,
    status: row.status,
    startedAt: row.startedAt,
    readyAt: row.readyAt,
    recipeId: row.recipeId,
    unitsProcessing: row.unitsProcessing,
    done: isMachineDone(row, now),
    progress: machineProgress(row, now),
  };
}
