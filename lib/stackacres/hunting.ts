/**
 * What lives in the Deep Woods, what a clean harvest brings home, and which
 * bow is in hand.
 *
 * ETHICAL BY RULE, NOT BY LABEL. Three things hold the loop honest:
 *
 * - Only a GROWN animal can be taken. Every band has its young with it (a
 *   fawn, a kit, a piglet), and he can never draw on one.
 * - Deer and boar are big game and need a Hunting Tag, bought for Gold at the
 *   Supply Store and capped per game week (./hunting-tags.ts). Rabbits are
 *   small game and need none.
 * - A shot is clean or it goes wide. It never wounds one (./hunt-shot.ts).
 *
 * Pure, and split from ./hunt-band.ts (the stalk) and ./hunt-shot.ts
 * (the shot) the same way ./fishing.ts is split from ./fishing-gauge.ts:
 * this file is the catalogue, the odds and the yields. WHOSE trail he finds
 * and how well a shot lands are the server's to decide (`startStackAcresHunt`, `takeStackAcresShot`), never the client's.
 *
 * Item ids: `meat` is the game meat every harvest gives (it has been a stored
 * inventory id since the first hunting pass); a shot in the
 * heart gives `prime_venison` instead, plus a clean pelt from big game.
 *
 * Internal ids `bow` and `longbow` are never shown to a player.
 */

import { levelForXp, type SkillXp } from "./skills";

/* ------------------------------------------------------------------ */
/* Quarry                                                              */
/* ------------------------------------------------------------------ */

export const QUARRY_SPECIES = ["rabbit", "deer", "boar"] as const;

export type QuarrySpecies = (typeof QUARRY_SPECIES)[number];

/** Out of 100, the same common/uncommon/rare shape ./fishing.ts's own
 *  `FISH_WEIGHTS` uses. */
const QUARRY_WEIGHTS: Readonly<Record<QuarrySpecies, number>> = {
  rabbit: 55,
  deer: 32,
  boar: 13,
};

export interface QuarryDef {
  readonly label: string;
  /** Big game needs a Hunting Tag; small game does not. */
  readonly bigGame: boolean;
  /** Game meat a clean harvest gives. Always at least 1. */
  readonly meat: number;
  /** Clean pelts a clean harvest gives. Small game gives none. */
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

/* ------------------------------------------------------------------ */
/* Yield                                                               */
/* ------------------------------------------------------------------ */

/** How well a shot landed. `prime` is the heart. */
export type ShotQuality = "clean" | "prime";

export interface HarvestYield {
  readonly item: "meat" | "prime_venison";
  readonly quantity: number;
  /** Clean pelts, on top of the meat. */
  readonly pelts: number;
}

/**
 * What a clean harvest brings home. Small game has no prime cut (a rabbit is
 * a rabbit), so a prime shot at one is still plain game meat.
 */
export function harvestYield(species: QuarrySpecies, quality: ShotQuality): HarvestYield {
  const def = QUARRY_CATALOGUE[species];
  const prime = quality === "prime" && def.bigGame;
  return { item: prime ? "prime_venison" : "meat", quantity: def.meat, pelts: def.pelts };
}

/* ------------------------------------------------------------------ */
/* Gear                                                                */
/* ------------------------------------------------------------------ */

export const HUNTING_WEAPONS = ["bow", "longbow"] as const;

export type HuntingWeapon = (typeof HUNTING_WEAPONS)[number];

export interface HuntingWeaponDef {
  readonly label: string;
  /** One line for the slot's title, same shape as `BeltToolDef.hint`. */
  readonly hint: string;
  /** A painter in components/arcade/stackacres/stackacres-art.ts, kept a
   *  plain string so this file stays free of a components/ import. */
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

/**
 * The Longbow's gate: Hunting skill level, the way Palia gates each bow tier
 * on its own skill. DERIVED, NEVER STORED -- the level comes from the XP the
 * server already keeps (./skills.ts), so there is no second source of truth
 * and nothing to migrate.
 */
export const LONGBOW_HUNTING_LEVEL = 4;

export function longbowUnlocked(skills: SkillXp): boolean {
  return levelForXp(skills.hunting) >= LONGBOW_HUNTING_LEVEL;
}

/** The best bow this farmer may carry. There is never an empty-handed state. */
export function bestWeapon(skills: SkillXp): HuntingWeapon {
  return longbowUnlocked(skills) ? "longbow" : "bow";
}

/** Hunting XP one clean harvest earns. A spooked shot earns none. */
export const HUNTING_XP: Readonly<Record<QuarrySpecies, number>> = {
  rabbit: 6,
  deer: 14,
  boar: 20,
};

/** Extra XP for a prime shot. */
export const PRIME_SHOT_XP = 4;

export function huntingXp(species: QuarrySpecies, quality: ShotQuality): number {
  return HUNTING_XP[species] + (quality === "prime" ? PRIME_SHOT_XP : 0);
}
