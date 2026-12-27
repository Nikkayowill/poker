/**
 * What lives in the Deep Woods, what a clean harvest brings home, and which bow is in hand. The server decides the
 * animal, its maturity and how the shot lands.
 */

import { levelForXp, type SkillXp } from "./skills";

export const QUARRY_SPECIES = ["rabbit", "deer", "boar"] as const;

export type QuarrySpecies = (typeof QUARRY_SPECIES)[number];

const QUARRY_WEIGHTS: Readonly<Record<QuarrySpecies, number>> = {
  rabbit: 55,
  deer: 32,
  boar: 13,
};

interface QuarryDef {
  readonly label: string;
  /** Big game needs a Hunting Tag; small game does not. */
  readonly bigGame: boolean;
  readonly meat: number;
  readonly pelts: number;
}

export const QUARRY_CATALOGUE: Readonly<Record<QuarrySpecies, QuarryDef>> = {
  rabbit: { label: "Rabbit", bigGame: false, meat: 1, pelts: 0 },
  deer: { label: "Deer", bigGame: true, meat: 3, pelts: 1 },
  boar: { label: "Boar", bigGame: true, meat: 5, pelts: 1 },
};

export function isBigGame(species: QuarrySpecies): boolean {
  return QUARRY_CATALOGUE[species].bigGame;
}

/** The hour's lean on who is about. Deer feed at first and last light, boar root about after dark, and the middle
 *  of the day belongs to rabbits. A lean, not a gate: anything can turn up at any hour. */
export function hourLean(species: QuarrySpecies, hour: number): number {
  const firstOrLastLight = (hour >= 5 && hour < 9) || (hour >= 17 && hour < 21);
  const dark = hour >= 21 || hour < 5;
  if (species === "deer") return firstOrLastLight ? 1.35 : dark ? 0.9 : 0.75;
  if (species === "boar") return dark ? 1.6 : firstOrLastLight ? 1 : 0.7;
  return dark ? 0.85 : firstOrLastLight ? 0.9 : 1.15;
}

export interface WoodsRoll {
  readonly weapon: HuntingWeapon;
  /** Deer and boar are only trailed with a tag in the pack. */
  readonly tag: boolean;
  /** The farm's hour, 0 to 24. */
  readonly hour: number;
}

/**
 * Whose trail he picks up. Boar only roam for a hunter with a Longbow: the bow
 * is for rabbit and deer, and a bigger animal wants a bigger bow. Without a tag
 * he keeps to rabbits, so energy is never spent on an animal he cannot take.
 * Takes the RNG as a parameter, same reason `pickCaughtFish` does.
 */
export function rollTrail({ weapon, tag, hour }: WoodsRoll, random: () => number = Math.random): QuarrySpecies {
  const pool = QUARRY_SPECIES.filter((species) => (tag || !isBigGame(species)) && (species !== "boar" || weapon === "longbow"));
  const weights = pool.map((species) => QUARRY_WEIGHTS[species] * hourLean(species, hour));
  let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [i, species] of pool.entries()) {
    roll -= weights[i];
    if (roll < 0) return species;
  }
  return pool[pool.length - 1];
}

export type ShotQuality = "clean" | "prime";

export interface HarvestYield {
  readonly item: "meat" | "prime_venison";
  readonly quantity: number;
  readonly pelts: number;
}

export function harvestYield(species: QuarrySpecies, quality: ShotQuality): HarvestYield {
  const def = QUARRY_CATALOGUE[species];
  const prime = quality === "prime" && def.bigGame;
  return { item: prime ? "prime_venison" : "meat", quantity: def.meat, pelts: def.pelts };
}

export type HuntingWeapon = "bow" | "longbow";

export const LONGBOW_HUNTING_LEVEL = 4;

export function longbowUnlocked(skills: SkillXp): boolean {
  return levelForXp(skills.hunting) >= LONGBOW_HUNTING_LEVEL;
}

export function bestWeapon(skills: SkillXp): HuntingWeapon {
  return longbowUnlocked(skills) ? "longbow" : "bow";
}

export const HUNTING_XP: Readonly<Record<QuarrySpecies, number>> = {
  rabbit: 6,
  deer: 14,
  boar: 20,
};

export const PRIME_SHOT_XP = 4;

export function huntingXp(species: QuarrySpecies, quality: ShotQuality): number {
  return HUNTING_XP[species] + (quality === "prime" ? PRIME_SHOT_XP : 0);
}
