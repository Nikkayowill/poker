/**
 * The farmer's axe, and how much a swing does. Wood is paid per point of tree health, so a better axe saves swings
 * and energy, never pays more Wood.
 */

import type { MaterialCost } from "./machine-items";
import { forestrySwingsShaved } from "./skills";

export const AXE_LEVELS = [1, 2, 3] as const;
export type AxeLevel = (typeof AXE_LEVELS)[number];

export const STARTING_AXE_LEVEL: AxeLevel = 1;

export const AXE_SWING_ENERGY = 2;

export const TOO_TIRED_TO_CHOP = "You're worn out. Eat something, or sleep once it's evening.";

export const AXE_DAMAGE: Readonly<Record<AxeLevel, number>> = { 1: 1, 2: 2, 3: 3 };

export interface AxeLevelDef {
  readonly level: AxeLevel;
  readonly label: string;
  readonly materials: readonly MaterialCost[] | null;
  readonly gold: number | null;
}

export const AXE_LEVEL_DEFS: Readonly<Record<AxeLevel, AxeLevelDef>> = {
  1: { level: 1, label: "Old Axe", materials: null, gold: null },
  2: { level: 2, label: "Honed Axe", materials: [{ item: "wood", quantity: 30 }], gold: 1_500 },
  3: {
    level: 3,
    label: "Steel Axe",
    materials: [
      { item: "wood", quantity: 60 },
      { item: "stone", quantity: 30 },
    ],
    gold: 8_000,
  },
};

export type AxePayment = "materials" | "gold";

export function isAxeLevel(value: unknown): value is AxeLevel {
  return typeof value === "number" && (AXE_LEVELS as readonly number[]).includes(value);
}

export function nextAxeLevel(level: AxeLevel): AxeLevel | null {
  const next = level + 1;
  return isAxeLevel(next) ? next : null;
}

export function swingsToFell(health: number, level: AxeLevel): number {
  return Math.max(1, Math.ceil(health / AXE_DAMAGE[level]));
}

export function skilledAxeDamage(health: number, axe: AxeLevel, forestry: number): number {
  const swings = Math.max(1, swingsToFell(health, axe) - forestrySwingsShaved(forestry));
  return Math.ceil(health / swings);
}
