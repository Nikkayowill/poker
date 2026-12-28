/**
 * What lives in the Deep Woods, what a clean harvest brings home, and the two weapons a hunter can buy. The server decides the
 * animal, its maturity and how the shot lands.
 */

import { levelForXp, type SkillXp } from "./skills";

export const QUARRY_SPECIES = ["rabbit", "squirrel", "turkey", "pheasant", "raccoon", "fox", "coyote", "deer", "boar", "elk", "bear"] as const;

export type QuarrySpecies = (typeof QUARRY_SPECIES)[number];

interface QuarryDef {
  readonly label: string;
  /** Big game needs a Hunting Tag; small game does not. */
  readonly bigGame: boolean;
  /** Too much animal for a bow: it wants the rifle. */
  readonly heavy: boolean;
  /** How often its trail turns up beside the others. */
  readonly weight: number;
  readonly meat: number;
  readonly pelts: number;
  readonly xp: number;
  /** When it is about most: first and last light, after dark, or in the day. */
  readonly active: "twilight" | "night" | "day";
}

export const QUARRY_CATALOGUE: Readonly<Record<QuarrySpecies, QuarryDef>> = {
  rabbit: { label: "Rabbit", bigGame: false, heavy: false, weight: 30, meat: 1, pelts: 0, xp: 6, active: "day" },
  squirrel: { label: "Squirrel", bigGame: false, heavy: false, weight: 14, meat: 1, pelts: 0, xp: 6, active: "day" },
  turkey: { label: "Turkey", bigGame: false, heavy: false, weight: 10, meat: 1, pelts: 0, xp: 8, active: "day" },
  pheasant: { label: "Pheasant", bigGame: false, heavy: false, weight: 9, meat: 1, pelts: 0, xp: 7, active: "twilight" },
  raccoon: { label: "Raccoon", bigGame: false, heavy: false, weight: 8, meat: 1, pelts: 0, xp: 8, active: "night" },
  fox: { label: "Fox", bigGame: false, heavy: false, weight: 6, meat: 0, pelts: 1, xp: 10, active: "twilight" },
  coyote: { label: "Coyote", bigGame: false, heavy: false, weight: 5, meat: 0, pelts: 1, xp: 10, active: "night" },
  deer: { label: "Deer", bigGame: true, heavy: false, weight: 44, meat: 3, pelts: 1, xp: 14, active: "twilight" },
  boar: { label: "Boar", bigGame: true, heavy: true, weight: 14, meat: 5, pelts: 1, xp: 20, active: "night" },
  elk: { label: "Elk", bigGame: true, heavy: true, weight: 9, meat: 5, pelts: 1, xp: 22, active: "twilight" },
  bear: { label: "Bear", bigGame: true, heavy: true, weight: 5, meat: 4, pelts: 2, xp: 24, active: "day" },
};

export function isBigGame(species: QuarrySpecies): boolean {
  return QUARRY_CATALOGUE[species].bigGame;
}

/** The hour's lean on who is about. A lean, not a gate: anything can turn up at any hour. */
function hourLean(species: QuarrySpecies, hour: number): number {
  const firstOrLastLight = (hour >= 5 && hour < 9) || (hour >= 17 && hour < 21);
  const dark = hour >= 21 || hour < 5;
  const { active } = QUARRY_CATALOGUE[species];
  if (active === "twilight") return firstOrLastLight ? 1.35 : dark ? 0.9 : 0.75;
  if (active === "night") return dark ? 1.6 : firstOrLastLight ? 1 : 0.7;
  return dark ? 0.85 : firstOrLastLight ? 0.9 : 1.15;
}

interface WoodsRoll {
  readonly weapon: HuntingWeapon;
  /** Deer and boar are only trailed with a tag in the pack. */
  readonly tag: boolean;
  /** The farm's hour, 0 to 24. */
  readonly hour: number;
}

/**
 * Whose trail he picks up. Boar, elk and bear only roam for a hunter with a
 * rifle: a bow is not enough for them. Without a tag he keeps to small
 * game, so energy is never spent on an animal he cannot take. Takes the RNG as a
 * parameter, same reason `pickCaughtFish` does.
 */
export function rollTrail({ weapon, tag, hour }: WoodsRoll, random: () => number = Math.random): QuarrySpecies {
  const pool = QUARRY_SPECIES.filter((species) => {
    const { bigGame, heavy } = QUARRY_CATALOGUE[species];
    return (tag || !bigGame) && (!heavy || weapon === "rifle");
  });
  const weights = pool.map((species) => QUARRY_CATALOGUE[species].weight * hourLean(species, hour));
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

export const HUNTING_WEAPONS = ["bow", "rifle"] as const;

export type HuntingWeapon = (typeof HUNTING_WEAPONS)[number];

export const WEAPON_LABELS: Readonly<Record<HuntingWeapon, string>> = { bow: "Bow", rifle: "Rifle" };

/** Gold, paid once at the Store. */
export const WEAPON_PRICES: Readonly<Record<HuntingWeapon, number>> = { bow: 250, rifle: 1_500 };

export const RIFLE_HUNTING_LEVEL = 4;

export function rifleUnlocked(skills: SkillXp): boolean {
  return levelForXp(skills.hunting) >= RIFLE_HUNTING_LEVEL;
}

export type OwnedWeapons = Readonly<Record<HuntingWeapon, boolean>>;

export const NO_WEAPONS: OwnedWeapons = { bow: false, rifle: false };

export const PRIME_SHOT_XP = 4;

export function huntingXp(species: QuarrySpecies, quality: ShotQuality): number {
  return QUARRY_CATALOGUE[species].xp + (quality === "prime" ? PRIME_SHOT_XP : 0);
}
