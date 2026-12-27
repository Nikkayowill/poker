/** Whether a bed reads wet, and the tint that says so. */

import type { StackAcresUnitState } from "./units";

export const NO_TINT = 0xffffff;

export const ENRICHED_SOIL_TINT = 0xd6f0b4;

export const WET_SOIL_TINT = 0xc09b78;

export interface BedOccupant {
  state: StackAcresUnitState;
}

export function bedIsWet(unit: BedOccupant | null): boolean {
  if (!unit) return false;
  return unit.state !== "dry" && unit.state !== "mucked";
}

export function blendTints(a: number, b: number): number {
  let out = 0;
  for (const shift of [16, 8, 0]) {
    const channel = Math.round((((a >> shift) & 0xff) * ((b >> shift) & 0xff)) / 0xff);
    out |= channel << shift;
  }
  return out;
}

export function soilTint(bed: { enriched: boolean; wet: boolean }): number {
  const base = bed.enriched ? ENRICHED_SOIL_TINT : NO_TINT;
  return bed.wet ? blendTints(base, WET_SOIL_TINT) : base;
}

export const SEEDS_UNTIL_PROGRESS = 0.2;

export function showsSeeds(unit: { state: StackAcresUnitState; progress: number | null }): boolean {
  if (unit.state === "ready" || unit.state === "mucked") return false;
  return (unit.progress ?? 0) < SEEDS_UNTIL_PROGRESS;
}
