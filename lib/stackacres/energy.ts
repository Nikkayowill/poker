/**
 * Energy: a stored level plus the time it was true, computed on read. It powers fishing, chopping and clearing,
 * and is never bought with Gold.
 */

import type { MachineItemId } from "./machine-items";

export const ENERGY_MAX = 100;
export const ENERGY_REGEN_CAP = 50;
export const ENERGY_REGEN_MS = 6 * 60 * 1000;
export const ENERGY_START = ENERGY_MAX;
export const COOKING_ENERGY_PER_BATCH = 1;
export const TOO_TIRED_TO_COOK = "You’re too tired to cook this. Make a quick snack at the stove or campfire.";
export const FISHING_CAST_ENERGY = 5;
export const TOO_TIRED_TO_FISH = "You're too tired to fish. Open your Bag to eat lunch or set up a free campfire at the Homestead.";
export const HUNTING_STALK_ENERGY = 10;
export const TOO_TIRED_TO_HUNT = "You're too tired to hunt. Open your Bag to eat lunch or set up a free campfire at the Homestead.";

export const FOOD_ITEMS = [
  "bread", "biscuits", "cake", "salad", "coleslaw", "stew", "pot_pie", "meat_pie", "venison_stew",
  "fish_fry", "fish_chowder", "catfish_stew",
] as const;
export type FoodItem = (typeof FOOD_ITEMS)[number];

export const FOOD_ENERGY: Readonly<Record<FoodItem, number>> = {
  bread: 20,
  biscuits: 12,
  cake: 25,
  salad: 15,
  coleslaw: 15,
  stew: 50,
  pot_pie: 50,
  meat_pie: 50,
  venison_stew: 55,
  fish_fry: 40,
  fish_chowder: 50,
  catfish_stew: 50,
};

export function isFoodItem(value: string): value is FoodItem & MachineItemId {
  return (FOOD_ITEMS as readonly string[]).includes(value);
}

export interface StackAcresEnergyAnchor {
  level: number;
  updatedAt: string;
}

/**
 * The anchor as of `now`: regen applied, and `updatedAt` moved forward only by whole points earned, so a partial
 * point in progress is never lost when a new anchor is written.
 */
export function settleEnergy(anchor: StackAcresEnergyAnchor | null, now: Date): StackAcresEnergyAnchor {
  const nowMs = now.getTime();
  if (!anchor) return { level: ENERGY_START, updatedAt: now.toISOString() };
  const level = Math.max(0, Math.min(ENERGY_MAX, Math.trunc(anchor.level)));
  const at = Date.parse(anchor.updatedAt);
  if (level >= ENERGY_REGEN_CAP || !Number.isFinite(at)) {
    return { level, updatedAt: now.toISOString() };
  }
  const ticks = Math.floor(Math.max(0, nowMs - at) / ENERGY_REGEN_MS);
  const regenerated = level + ticks;
  if (regenerated >= ENERGY_REGEN_CAP) return { level: ENERGY_REGEN_CAP, updatedAt: now.toISOString() };
  return { level: regenerated, updatedAt: new Date(at + ticks * ENERGY_REGEN_MS).toISOString() };
}

export function energyAt(anchor: StackAcresEnergyAnchor | null, now: Date): number {
  return settleEnergy(anchor, now).level;
}

export function restedEnergy(now: Date): StackAcresEnergyAnchor {
  return { level: ENERGY_MAX, updatedAt: now.toISOString() };
}

export function applyEnergyDelta(
  anchor: StackAcresEnergyAnchor | null,
  delta: number,
  now: Date,
): StackAcresEnergyAnchor | null {
  const settled = settleEnergy(anchor, now);
  const next = settled.level + delta;
  if (next < 0) return null;
  return { level: Math.min(ENERGY_MAX, next), updatedAt: settled.updatedAt };
}

