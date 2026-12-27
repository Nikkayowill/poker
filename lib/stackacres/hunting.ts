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

export interface QuarryDef {
  readonly label: string;
  readonly youngLabel: string;
  readonly bigGame: boolean;
  readonly meat: number;
  readonly pelts: number;
}

export const QUARRY_CATALOGUE: Readonly<Record<QuarrySpecies, QuarryDef>> = {
  rabbit: { label: "Rabbit", youngLabel: "Kit", bigGame: false, meat: 1, pelts: 0 },
  deer: { label: "Deer", youngLabel: "Fawn", bigGame: true, meat: 3, pelts: 1 },
  boar: { label: "Boar", youngLabel: "Piglet", bigGame: true, meat: 5, pelts: 1 },
};

export function isBigGame(species: QuarrySpecies): boolean {
  return QUARRY_CATALOGUE[species].bigGame;
}

export const MATURE_SHARE = 0.78;

export interface Sighting {
  readonly species: QuarrySpecies;
  readonly mature: boolean;
}

export function rollSighting(weapon: HuntingWeapon, random: () => number = Math.random): Sighting {
  const pool = QUARRY_SPECIES.filter((species) => species !== "boar" || weapon === "longbow");
  const total = pool.reduce((sum, species) => sum + QUARRY_WEIGHTS[species], 0);
  const roll = random() * total;
  let acc = 0;
  let species: QuarrySpecies = pool[pool.length - 1];
  for (const candidate of pool) {
    acc += QUARRY_WEIGHTS[candidate];
    if (roll < acc) {
      species = candidate;
      break;
    }
  }
  return { species, mature: random() < MATURE_SHARE };
}

export function sightingLabel(sighting: Sighting): string {
  const def = QUARRY_CATALOGUE[sighting.species];
  return sighting.mature ? def.label : def.youngLabel;
}

export function whyNotTakeable(sighting: Sighting, hasTag: boolean): string | null {
  if (!sighting.mature) {
    return `A ${QUARRY_CATALOGUE[sighting.species].youngLabel.toLowerCase()}. Too young to take. Let it grow.`;
  }
  if (isBigGame(sighting.species) && !hasTag) {
    return `A ${QUARRY_CATALOGUE[sighting.species].label.toLowerCase()}. You need a Hunting Tag for big game. The Supply Store sells them.`;
  }
  return null;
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

export const HUNTING_WEAPONS = ["bow", "longbow"] as const;

export type HuntingWeapon = (typeof HUNTING_WEAPONS)[number];

export interface HuntingWeaponDef {
  readonly label: string;
  readonly hint: string;
  readonly icon: string;
}

export const HUNTING_WEAPON_DEFS: Readonly<Record<HuntingWeapon, HuntingWeaponDef>> = {
  bow: {
    label: "Hunting Bow",
    hint: "Stalk quietly, steady your breath and take one clean shot.",
    icon: "ico-bow",
  },
  longbow: {
    label: "Longbow",
    hint: "Reaches farther and opens the woods to boar.",
    icon: "ico-longbow",
  },
};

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
