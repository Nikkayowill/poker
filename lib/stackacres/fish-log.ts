/**
 * The Fish Log: every kind a farmer has landed, how many, and the longest of each.
 *
 * Kept by the server (lib/server/stackacres-fish-log-store.ts), read by the Journal's Fish tab
 * and the catch card. It pays nothing. It only remembers.
 */

import { FISH_SPECIES, isFishSpecies, type FishSpecies } from "./fishing";

export interface FishLogEntry {
  readonly caught: number;
  /** The longest one, in millimetres. */
  readonly best: number;
}

export type FishLog = Readonly<Partial<Record<FishSpecies, FishLogEntry>>>;

export const EMPTY_FISH_LOG: FishLog = {};

/** Reads stored rows, dropping anything that is not a known fish with whole, positive numbers. */
export function parseFishLog(rows: readonly { species: unknown; caught: unknown; best_mm: unknown }[]): FishLog {
  const out: Partial<Record<FishSpecies, FishLogEntry>> = {};
  for (const row of rows) {
    if (typeof row.species !== "string" || !isFishSpecies(row.species)) continue;
    const caught = Math.trunc(Number(row.caught));
    const best = Math.trunc(Number(row.best_mm));
    if (caught >= 1 && best >= 1) out[row.species] = { caught, best };
  }
  return out;
}

/** The log with one more catch in it. */
export function logCatch(log: FishLog, species: FishSpecies, length: number): FishLog {
  const held = log[species];
  return { ...log, [species]: { caught: (held?.caught ?? 0) + 1, best: Math.max(held?.best ?? 0, length) } };
}

/** What makes a catch worth shouting about, against the log as it stood before it. */
export function catchNews(before: FishLog, species: FishSpecies, length: number): "new" | "record" | null {
  const held = before[species];
  if (!held) return "new";
  return length > held.best ? "record" : null;
}

export function kindsCaught(log: FishLog): number {
  return FISH_SPECIES.filter((species) => log[species]).length;
}
