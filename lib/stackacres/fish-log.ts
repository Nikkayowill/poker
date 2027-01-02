/**
 * The Fish Log: every kind a farmer has landed, how many, and the longest of each.
 *
 * Kept by the server (lib/server/stackacres-fish-log-store.ts), opened from the Fish filter in Items
 * and the catch card. It pays nothing. It only remembers.
 */

import { fishSizeShare, FISH_SPECIES, isFishSpecies, type FishSpecies } from "./fishing";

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

export function isTrophy(species: FishSpecies, length: number): boolean {
  return fishSizeShare(species, length) >= 0.8;
}

/** Each page is earned by the catches already in the server log, including older farms. */
export const JONAH_PAGES = [
  {
    title: "Sunday supper",
    fish: ["bluegill", "trout", "catfish"],
    note: "Three bluegill and a scoop of flour for a fry. Two trout, two potatoes and an onion for chowder. Save a carrot for the catfish stew.",
  },
  {
    title: "After chores",
    fish: ["walleye", "eel", "squid"],
    note: "I used to think Dad liked the quiet after dark. Then I saw what he was pulling up. Try midwater for walleye, then go deep for eel. The squid are down by the harbour.",
  },
  {
    title: "A day on the pier",
    fish: ["herring", "mackerel", "flounder", "tuna"],
    note: "Herring up top, mackerel in the middle, flounder on the sand. Keep a radish from the garden for a long cast at tuna before dark.",
  },
  {
    title: "The two big ones",
    fish: ["sturgeon", "marlin"],
    note: "Give it some distance. Try the lake for sturgeon or the harbour for marlin. When you see the shiver, get ready for a run across the water.",
  },
] as const satisfies readonly { title: string; fish: readonly FishSpecies[]; note: string }[];

export function pageCount(log: FishLog, fish: readonly FishSpecies[]): number {
  return fish.filter((s) => log[s]).length;
}
