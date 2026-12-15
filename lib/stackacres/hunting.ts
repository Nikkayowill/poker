/**
 * What lives in the Deep Woods, what a clean harvest brings home, and which
 * bow is in hand.
 *
 * ETHICAL BY RULE, NOT BY LABEL. Three things hold the loop honest:
 *
 * - Only a MATURE animal can be taken. Young ones (a fawn, a kit, a piglet)
 *   still wander the woods, and the ring refuses them.
 * - Deer and boar are big game and need a Hunting Tag, bought for Gold at the
 *   Supply Store and capped per game week (./hunting-tags.ts). Rabbits are
 *   small game and need none.
 * - A shot is clean or it is nothing. A release in the red aborts and
 *   spooks the animal; it never wounds one (./hunt-aim.ts).
 *
 * Pure, and split from ./hunt-proximity.ts (the stalk) and ./hunt-aim.ts
 * (the shot) the same way ./fishing.ts is split from ./fishing-gauge.ts:
 * this file is the catalogue, the odds and the yields. WHICH animal a stalk
 * meets, whether it is mature and how well a shot lands are all the server's
 * to decide (`startStackAcresHunt`, `takeStackAcresShot`), never the client's.
 *
 * Item ids: `meat` is the game meat every harvest gives (it has been a stored
 * inventory id since the first hunting pass); a shot in the heart of the
 * green gives `prime_venison` instead, plus a clean pelt from big game.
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
  /** What a young one of this species is called. */
  readonly youngLabel: string;
  /** Big game needs a Hunting Tag; small game does not. */
  readonly bigGame: boolean;
  /** Game meat a clean harvest gives. Always at least 1. */
  readonly meat: number;
  /** Clean pelts a clean harvest gives. Small game gives none. */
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

/** Share of the woods' animals that are grown. The rest are young and left alone. */
export const MATURE_SHARE = 0.78;

export interface Sighting {
  readonly species: QuarrySpecies;
  readonly mature: boolean;
}

/**
 * What a walk into the brush turns up. Boar only roams for a hunter with a
 * Longbow: the bow is for rabbit and deer, and a bigger animal wants a
 * bigger bow. Takes the RNG as a parameter, same reason `pickCaughtFish` does.
 */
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

/**
 * What a farm that has never taken an animal is sent: a grown rabbit, so
 * Ray's first hunt works the first time. It needs no tag and cannot be
 * turned away as too young. Once a clean shot has earned Hunting XP the
 * woods roll as normal.
 */
export const FIRST_SIGHTING: Sighting = { species: "rabbit", mature: true };

/** The sighting for a hunter with `xp` Hunting XP to their name. */
export function sightingFor(xp: number, weapon: HuntingWeapon, random: () => number = Math.random): Sighting {
  return xp > 0 ? rollSighting(weapon, random) : FIRST_SIGHTING;
}

/** What a sighting is called on screen: "Deer", or "Fawn" for a young one. */
export function sightingLabel(sighting: Sighting): string {
  const def = QUARRY_CATALOGUE[sighting.species];
  return sighting.mature ? def.label : def.youngLabel;
}

/** What a sighting that cannot be taken says, or null when it can be. */
export function whyNotTakeable(sighting: Sighting, hasTag: boolean): string | null {
  if (!sighting.mature) {
    return `A ${QUARRY_CATALOGUE[sighting.species].youngLabel.toLowerCase()}. Too young to take. Let it grow.`;
  }
  if (isBigGame(sighting.species) && !hasTag) {
    return `A ${QUARRY_CATALOGUE[sighting.species].label.toLowerCase()}. You need a Hunting Tag for big game. The Supply Store sells them.`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Yield                                                               */
/* ------------------------------------------------------------------ */

/** How well a shot landed. `prime` is the heart of the green band. */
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
