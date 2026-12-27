/** The pond's catchable fish. The server decides which one a cast lands. */

export const FISH_SPECIES = ["bluegill", "trout", "catfish"] as const;

export type FishSpecies = (typeof FISH_SPECIES)[number];

export function isFishSpecies(value: string): value is FishSpecies {
  return (FISH_SPECIES as readonly string[]).includes(value);
}

export const FISH_WEIGHTS: Readonly<Record<FishSpecies, number>> = {
  bluegill: 60,
  trout: 30,
  catfish: 10,
};

export const BAIT_FISH_WEIGHTS: Readonly<Record<FishSpecies, number>> = {
  bluegill: 30,
  trout: 45,
  catfish: 25,
};

export type CastTier = "short" | "mid" | "long" | "perfect";

export const PERFECT_CAST = 0.97;

export function castTier(power: number): CastTier {
  if (power >= PERFECT_CAST) return "perfect";
  if (power >= 0.75) return "long";
  if (power >= 0.35) return "mid";
  return "short";
}

export const CAST_FISH_WEIGHTS: Readonly<Record<CastTier, { readonly plain: Readonly<Record<FishSpecies, number>>; readonly bait: Readonly<Record<FishSpecies, number>> }>> = {
  short: { plain: { bluegill: 75, trout: 22, catfish: 3 }, bait: { bluegill: 45, trout: 40, catfish: 15 } },
  mid: { plain: FISH_WEIGHTS, bait: BAIT_FISH_WEIGHTS },
  long: { plain: { bluegill: 50, trout: 35, catfish: 15 }, bait: { bluegill: 22, trout: 48, catfish: 30 } },
  perfect: { plain: { bluegill: 40, trout: 40, catfish: 20 }, bait: { bluegill: 15, trout: 45, catfish: 40 } },
};

export const FISHING_BAIT_ITEM = "radish";

export function pickCaughtFish(random: () => number, bait: boolean, cast: CastTier): FishSpecies {
  const weights = CAST_FISH_WEIGHTS[cast][bait ? "bait" : "plain"];
  const roll = random() * 100;
  let acc = 0;
  for (const species of FISH_SPECIES) {
    acc += weights[species];
    if (roll < acc) return species;
  }
  return FISH_SPECIES[FISH_SPECIES.length - 1];
}
