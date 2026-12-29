/** The pouch of radish seed Ray hands a new player, once, so the first loop needs no shop. */

import type { SeedStock, StackAcresCrop } from "./catalogue";

export const STARTER_SEED_CROP: StackAcresCrop = "radish";
export const STARTER_SEED_COUNT = 3;
export const STARTER_CARROT_COUNT = 3;

/** Only a confirmed drop in the starter crop should interrupt play with a pouch hint. */
export function starterSeedHint(before: SeedStock, after: SeedStock): string | null {
  const left = after[STARTER_SEED_CROP] ?? 0;
  const previous = before[STARTER_SEED_CROP] ?? 0;
  if (previous > STARTER_SEED_COUNT || previous <= left) return null;
  if (left > 0) return `${left} radish seed${left === 1 ? "" : "s"} left in your pouch.`;
  if (Object.values(after).some((qty) => qty && qty > 0)) return "Last radish seed planted. Your pouch switched to another crop.";
  return "Seed pouch empty. Take the west road to Cora’s stall in town for wheat or carrot seeds.";
}

export const STARTER_SEEDS_LEDGER_KEY = "starter_seeds_claimed";
