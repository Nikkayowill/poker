/**
 * Every fish in StackAcres, where each one lives, and which one a cast gets.
 *
 * Pure: which fish takes the line is the server's call (lib/server/stackacres-fishing.ts
 * rolls `rollBite`), never the client's. The cast in lib/stackacres-td/fishing-cast.ts
 * decides WHEN a fish bites and the fight in ./fishing-gauge.ts decides whether it is
 * landed, not WHAT it is. Icons and sell prices live with every other inventory item in
 * ./machine-items.ts.
 *
 * Two waters: the inland lake pool and the City's harbour pool. Each has its own fish in four
 * rarities, and a few only bite at one end of the day. A cast rolls a rarity first (from
 * how far it was thrown and whether it was baited) and then one of that rarity's fish, so
 * adding a fish never changes how often a rare one comes up or what a cast is worth.
 */

export const FISH_SPECIES = [
  "bluegill",
  "perch",
  "trout",
  "bass",
  "carp",
  "walleye",
  "catfish",
  "pike",
  "eel",
  "koi",
  "sturgeon",
  "herring",
  "mackerel",
  "flounder",
  "striped_bass",
  "snapper",
  "pufferfish",
  "squid",
  "tuna",
  "marlin",
] as const;

export type FishSpecies = (typeof FISH_SPECIES)[number];

export function isFishSpecies(value: string): value is FishSpecies {
  return (FISH_SPECIES as readonly string[]).includes(value);
}

export const FISHING_DEPTHS = ["surface", "midwater", "bottom"] as const;
export type FishingDepth = (typeof FISHING_DEPTHS)[number];
export const DEPTH_LABEL = { surface: "Surface", midwater: "Midwater", bottom: "Bottom" } as const;

/** Best depth in the game. Every species can still visit the other layers. */
export const FISH_DEPTH: Readonly<Record<FishSpecies, FishingDepth>> = {
  bluegill: "surface", perch: "midwater", trout: "midwater", bass: "surface", carp: "bottom",
  walleye: "midwater", catfish: "bottom", pike: "midwater", eel: "bottom", koi: "surface", sturgeon: "bottom",
  herring: "surface", mackerel: "midwater", flounder: "bottom", striped_bass: "midwater", snapper: "bottom",
  pufferfish: "surface", squid: "bottom", tuna: "midwater", marlin: "surface",
};

export function biteWeight(species: FishSpecies, depth?: FishingDepth): number {
  // Higher rarities have a wider spread in sell prices. Keep each depth within the cast value budget.
  const boost = FISH[species].rarity === "common" ? 3 : 1.5;
  return FISH[species].weight * (depth === FISH_DEPTH[species] ? boost : 1);
}

export const FISHING_WATERS = ["lake", "harbour"] as const;
export type FishingWater = (typeof FISHING_WATERS)[number];

export const WATER_LABEL: Readonly<Record<FishingWater, string>> = {
  lake: "Homestead lake, creek & Far Field",
  harbour: "City river & harbour",
};

export const FISH_RARITIES = ["common", "uncommon", "rare", "legendary"] as const;
export type FishRarity = (typeof FISH_RARITIES)[number];

export const RARITY_LABEL: Readonly<Record<FishRarity, string>> = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  legendary: "Legendary",
};

/** Stars on the catch card and in the Fish Log: one for a common fish up to four. */
export function rarityStars(rarity: FishRarity): number {
  return FISH_RARITIES.indexOf(rarity) + 1;
}

export interface FishDef {
  readonly label: string;
  readonly water: FishingWater;
  readonly rarity: FishRarity;
  /** When it bites. Night is `isFishingNight`. */
  readonly when: "any" | "day" | "night";
  /** Its share of its own rarity's bites, against the others that are about. */
  readonly weight: number;
  /** Shortest and longest it grows, in millimetres. */
  readonly length: readonly [number, number];
  /** One line for the Fish Log. */
  readonly note: string;
}

export const FISH: Readonly<Record<FishSpecies, FishDef>> = {
  bluegill: { label: "Bluegill", water: "lake", rarity: "common", when: "any", weight: 6, length: [110, 300], note: "Round, bold and always hungry. Most people's first fish." },
  perch: { label: "Yellow Perch", water: "lake", rarity: "common", when: "any", weight: 3, length: [130, 340], note: "Swims in striped little schools near the dock." },
  trout: { label: "Trout", water: "lake", rarity: "uncommon", when: "any", weight: 6, length: [230, 680], note: "Never holds still. Watch for the pink stripe." },
  bass: { label: "Largemouth Bass", water: "lake", rarity: "uncommon", when: "any", weight: 3, length: [260, 650], note: "Hits hard, then makes a run for the weeds." },
  carp: { label: "Carp", water: "lake", rarity: "uncommon", when: "day", weight: 2, length: [350, 920], note: "Heavy and patient. It likes the bottom." },
  walleye: { label: "Walleye", water: "lake", rarity: "uncommon", when: "night", weight: 3, length: [300, 780], note: "Pale eyes made for hunting after sundown." },
  catfish: { label: "Catfish", water: "lake", rarity: "rare", when: "any", weight: 6, length: [400, 1150], note: "Lies in the mud and pulls like a tractor." },
  pike: { label: "Northern Pike", water: "lake", rarity: "rare", when: "day", weight: 3, length: [480, 1250], note: "Waits like a log, then goes off like a spring." },
  eel: { label: "Eel", water: "lake", rarity: "rare", when: "night", weight: 3, length: [400, 1050], note: "Comes out of the rocks when the lamps are lit." },
  koi: { label: "Koi", water: "lake", rarity: "rare", when: "any", weight: 1, length: [300, 850], note: "Somebody's pond fish, once. Nobody knows whose." },
  sturgeon: { label: "Lake Sturgeon", water: "lake", rarity: "legendary", when: "any", weight: 1, length: [1200, 2400], note: "Older than the farm. Ray swears he hooked it in '71." },
  herring: { label: "Herring", water: "harbour", rarity: "common", when: "any", weight: 5, length: [150, 380], note: "Silver by the hundred, right off the pier." },
  mackerel: { label: "Mackerel", water: "harbour", rarity: "common", when: "any", weight: 4, length: [200, 520], note: "Quick, stripy and gone before you know it." },
  flounder: { label: "Flounder", water: "harbour", rarity: "uncommon", when: "any", weight: 3, length: [220, 600], note: "Both eyes on one side. It hugs the sand." },
  striped_bass: { label: "Striped Bass", water: "harbour", rarity: "uncommon", when: "any", weight: 3, length: [380, 1100], note: "The one the harbour regulars come for." },
  snapper: { label: "Red Snapper", water: "harbour", rarity: "rare", when: "any", weight: 4, length: [300, 900], note: "Bright as a barn and twice as stubborn." },
  pufferfish: { label: "Pufferfish", water: "harbour", rarity: "uncommon", when: "day", weight: 2, length: [140, 420], note: "Mostly air and bad temper." },
  squid: { label: "Squid", water: "harbour", rarity: "uncommon", when: "night", weight: 3, length: [180, 560], note: "Follows the pier lights in after dark." },
  tuna: { label: "Yellowfin Tuna", water: "harbour", rarity: "rare", when: "day", weight: 3, length: [700, 2000], note: "All engine. Let it run, then bring it up." },
  marlin: { label: "Blue Marlin", water: "harbour", rarity: "legendary", when: "any", weight: 1, length: [1900, 4200], note: "The whole pier will stop to watch." },
};

export function fishRarity(species: FishSpecies): FishRarity {
  return FISH[species].rarity;
}

export function fishInWater(water: FishingWater): FishSpecies[] {
  return FISH_SPECIES.filter((species) => FISH[species].water === water);
}

/** The farm clock's night, for what bites: 6 PM to 6 AM, the same hours he can go to bed. */
export function isFishingNight(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 18 || h < 6;
}

/**
 * How well the cast was thrown, from its power bar (0 to 1): how far out the
 * float landed. Stardew's rule, farther from the bank is better water
 * (FishingRod.cs `clearWaterDistance` feeds its fish and quality rolls).
 */
export type CastTier = "short" | "mid" | "long" | "perfect";

export const PERFECT_CAST = 0.97;

export function castTier(power: number): CastTier {
  if (power >= PERFECT_CAST) return "perfect";
  if (power >= 0.75) return "long";
  if (power >= 0.35) return "mid";
  return "short";
}

type RarityOdds = Readonly<Record<FishRarity, number>>;

/**
 * Out of 100, per cast tier, without and with a radish on the hook.
 *
 * What a cast is worth in Gold is set here, not by how many fish there are: these
 * keep it where it was when the lake held three fish (fishing.test.ts pins both).
 * A legendary fish needs at least a mid cast.
 */
export const CAST_RARITY: Readonly<Record<CastTier, { readonly plain: RarityOdds; readonly bait: RarityOdds }>> = {
  short: { plain: { common: 76, uncommon: 21, rare: 3, legendary: 0 }, bait: { common: 46, uncommon: 39, rare: 15, legendary: 0 } },
  mid: { plain: { common: 61, uncommon: 30, rare: 8.6, legendary: 0.4 }, bait: { common: 32, uncommon: 45, rare: 22, legendary: 1 } },
  long: { plain: { common: 51, uncommon: 35, rare: 13, legendary: 1 }, bait: { common: 24, uncommon: 48, rare: 26, legendary: 2 } },
  perfect: { plain: { common: 41, uncommon: 40, rare: 17, legendary: 2 }, bait: { common: 17, uncommon: 45, rare: 35, legendary: 3 } },
};

export const FISHING_BAIT_ITEM = "radish";

/** What the water is like when the float goes in. */
export interface CastConditions {
  readonly water: FishingWater;
  readonly night: boolean;
  readonly bait: boolean;
  readonly cast: CastTier;
  readonly depth?: FishingDepth;
}

/** The fish of one rarity that are about right now. Never empty (fishing.test.ts). */
export function fishAbout(rarity: FishRarity, water: FishingWater, night: boolean): FishSpecies[] {
  return FISH_SPECIES.filter((species) => {
    const def = FISH[species];
    return def.rarity === rarity && def.water === water && (def.when === "any" || (def.when === "night") === night);
  });
}

/** Which fish a cast gets. Takes the RNG as a parameter so a test can hand it a fixed sequence. */
export function pickCaughtFish(random: () => number, { water, night, bait, cast, depth }: CastConditions): FishSpecies {
  const odds = CAST_RARITY[cast][bait ? "bait" : "plain"];
  const roll = random() * 100;
  let acc = 0;
  let rarity: FishRarity = "common";
  for (const each of FISH_RARITIES) {
    if (odds[each] === 0) continue;
    rarity = each;
    acc += odds[each];
    if (roll < acc) break;
  }
  const about = fishAbout(rarity, water, night);
  let left = random() * about.reduce((sum, species) => sum + biteWeight(species, depth), 0);
  for (const species of about) {
    left -= biteWeight(species, depth);
    if (left < 0) return species;
  }
  return about[about.length - 1];
}

/** How long this one is, in millimetres. Most are middling; the last tenth of the range is hard to come by. */
export function rollFishLength(species: FishSpecies, random: () => number): number {
  const [min, max] = FISH[species].length;
  const middling = (random() + random() + random()) / 3;
  return Math.round(min + (max - min) * middling);
}

export interface Bite {
  readonly species: FishSpecies;
  /** Millimetres. */
  readonly length: number;
}

export function rollBite(random: () => number, conditions: CastConditions): Bite {
  const species = pickCaughtFish(random, conditions);
  return { species, length: rollFishLength(species, random) };
}

/** "14.2 in", or feet and inches from three feet up: "4 ft 2 in". */
export function fishLengthLabel(millimetres: number): string {
  const inches = millimetres / 25.4;
  if (inches < 36) return `${inches.toFixed(1)} in`;
  const whole = Math.round(inches);
  return whole % 12 === 0 ? `${whole / 12} ft` : `${Math.floor(whole / 12)} ft ${whole % 12} in`;
}

/** 0 to 1: where this one sits between the smallest and the largest of its kind. */
export function fishSizeShare(species: FishSpecies, millimetres: number): number {
  const [min, max] = FISH[species].length;
  return Math.min(1, Math.max(0, (millimetres - min) / (max - min)));
}
