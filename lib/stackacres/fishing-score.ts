import { castTier, fishRarity, rarityStars, type FishSpecies } from "./fishing";

/** Personal arcade score only. No part of this goes into a catch request or changes a payout. */
export interface FishingRun {
  catches: number;
  score: number;
  best: number;
  gained: number;
  /** How much of the last fight was spent on the fish, 0 to 1. The derby scores it. */
  accuracy?: number;
}

export function startFishingRun(best = 0): FishingRun {
  return { catches: 0, score: 0, best: Number.isSafeInteger(best) && best > 0 ? best : 0, gained: 0 };
}

export function scoreCatch(run: FishingRun, species: FishSpecies, power: number, accuracy: number, precision = false): FishingRun {
  const cast = { short: 0, mid: 10, long: 25, perfect: 50 }[castTier(power)];
  const base = (precision ? 75 : 0) + 100 * rarityStars(fishRarity(species)) + cast + Math.round(100 * accuracy);
  const gained = Math.round(base * (1 + Math.min(run.catches, 5) * 0.2));
  const score = run.score + gained;
  return { catches: run.catches + 1, score, best: Math.max(run.best, score), gained, accuracy };
}
