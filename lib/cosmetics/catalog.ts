import { SEAT_ART_CHARACTERS, seatArtSrc } from "@/lib/scene/seat-art";
import type { ChipMaterial } from "@/lib/scene/chips/chip-spec";

export type Rarity = "standard" | "premium" | "rare" | "signature";

export const rarityLabels: Record<Rarity, string> = {
  standard: "Standard",
  premium: "Premium",
  rare: "Rare",
  signature: "Signature",
};

export type CosmeticSlot = "cardBack" | "avatar" | "chipDesign";

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  name: string;
  description: string;
  rarity: Rarity;
  price: number | null;
  art?: { base: string; ink: string };
  chip?: ChipMaterial;
  unlock?: { handsWon: number } | { chipsWon: number };
  adminOnly?: boolean;
}

export function avatarFigure(id: string): string {
  return seatArtSrc(id, 0);
}

export function avatarFace(id: string): string {
  return seatArtSrc(id, 0);
}

const cardBackCosmetics: Cosmetic[] = [
  {
    id: "back-house",
    slot: "cardBack",
    name: "House",
    description: "The room's own deck. Every table starts here.",
    rarity: "standard",
    price: 0,
    art: { base: "#1d4636", ink: "#8fbfa6" },
  },
  {
    id: "back-oxblood",
    slot: "cardBack",
    name: "Oxblood",
    description: "Deep red stock, engraved.",
    rarity: "standard",
    price: 25000,
    art: { base: "#5a1f22", ink: "#d9a2a0" },
  },
  {
    id: "back-slate",
    slot: "cardBack",
    name: "Slate",
    description: "Cool grey stock, engraved.",
    rarity: "standard",
    price: 25000,
    art: { base: "#2b3138", ink: "#9aa7b2" },
  },
  {
    id: "back-brass",
    slot: "cardBack",
    name: "Brass",
    description: "Warm metal ink under the lamp.",
    rarity: "premium",
    price: 250000,
    art: { base: "#4a3a1c", ink: "#d9b85d" },
  },
  {
    id: "back-midnight",
    slot: "cardBack",
    name: "Midnight",
    description: "Near-black stock, the engraving only catches up close.",
    rarity: "premium",
    price: 250000,
    art: { base: "#141a22", ink: "#6f7f96" },
  },
  {
    id: "back-ivory",
    slot: "cardBack",
    name: "Ivory Crest",
    description: "Bone stock, engraved in bronze. Rare enough to notice.",
    rarity: "rare",
    price: 400000,
    art: { base: "#ded6c2", ink: "#8a6a22" },
  },
  {
    id: "back-riverwood",
    slot: "cardBack",
    name: "Riverwood",
    description: "Awarded for playing a thousand hands in this room.",
    rarity: "signature",
    price: null,
    art: { base: "#23301f", ink: "#c9a25e" },
  },
];

/** Avatar ids are the seat-art roster's ids (lib/scene/seat-art.ts). A character added there needs an offer below. */
const characterAvatarOffers: Record<
  string,
  {
    name: string;
    description: string;
    price: number | null;
    unlock?: Cosmetic["unlock"];
    adminOnly?: boolean;
  }
> = {
  character1: {
    name: "Amara Cole",
    description: "Young. Fearless. Winning. Earned by winning 250 hands.",
    price: null,
    unlock: { handsWon: 250 },
  },
  character2: {
    name: "Jesse West",
    description: "Laid-back till the blinds hit. Earned by winning 750 hands.",
    price: null,
    unlock: { handsWon: 750 },
  },
  character3: {
    name: "Wyatt Morgan",
    description: "Rode in with a plan. Hasn't folded it yet. Earned by winning 1,500 hands.",
    price: null,
    unlock: { handsWon: 1_500 },
  },
  character4: { name: "Dan Park", description: "Self-taught. Self-made. Dangerous.", price: 0 },
  character5: { name: "Zay Brooks", description: "Half your age, twice your stack.", price: 80_000 },
  character6: { name: "Nico Nolan", description: "Reading chips like code. Sees what you don't.", price: 120_000 },
  character7: { name: "Kohl Davis", description: "Numbers never lie. Neither does she.", price: 170_000 },
  character8: { name: "Omar Salem", description: "Blank. Calculated. Unreadable.", price: 230_000 },
  character9: { name: "Ella Bennett", description: "Sweet as honey. Sharp as a blade.", price: 0 },
  character10: { name: "Marcus Vale", description: "All-in on his own game. Every hand.", price: 300_000 },
  character11: { name: "Milo Winters", description: "Collects tells like cards. Knows your every move.", price: 380_000 },
  character12: { name: "Zoraq", description: "No expression. No tells. No mercy.", price: 470_000 },
  character13: { name: "Ari Locke", description: "Broke the algorithm once. Keeps doing it.", price: 570_000 },
  character14: { name: "Adelaide Sinclair", description: "Old money plays tighter. She proves it every hand.", price: 680_000 },
  character15: { name: "Kira Voss", description: "Speaks in folds. Listens in calls.", price: 800_000 },
  character16: { name: "Danny Marsh", description: "Each hand like it's for everything. Because it is.", price: 930_000 },
  character17: { name: "Gunner Zane", description: "Streamed his way to the top. Chat's his co-pilot.", price: 1_070_000 },
  character18: { name: "Malik Devon", description: "Too young to doubt himself. Too good to care.", price: 1_220_000 },
  character19: { name: "Andre Boone", description: "Hidden behind shades. Never lets you in.", price: 1_380_000 },
  character20: { name: "Simone Hart", description: "Folds slowly. Wins fast.", price: 1_550_000 },
  character21: { name: "Rory Quinn", description: "Silent predator. Then the river hits.", price: 1_730_000 },
  character22: { name: "Kenji Sato", description: "Taught by legends. Teaches the table humility.", price: 1_920_000 },
  character23: { name: "Roy Castellan", description: "No cards, no problem. Makes every hand work.", price: 2_120_000 },
  character24: { name: "Declan Byrne", description: "Smiling bluff or genuine crush? Exactly the confusion he wants.", price: 2_330_000 },
  character25: { name: "Bodie Ferris", description: "Cap backwards, confidence forward.", price: 2_550_000 },
  character26: { name: "Emory Vance", description: "Silver hair, steel nerve. Been folding you since the '80s.", price: 2_780_000 },
  character27: { name: "Reggie Cross", description: "Doesn't blink. Doesn't bluff. Doesn't need to.", price: 3_020_000 },
  character28: { name: "Wren Callahan", description: "Quiet at the felt. Loud on the leaderboard.", price: 3_270_000 },
  character29: { name: "Haruto Kessler", description: "Three decades at the table. Still the one to watch.", price: 3_530_000 },
  character30: { name: "Wren Ashby", description: "Ink on her skin, math in her head. Reads you both.", price: 3_800_000 },
  character31: { name: "Cade Osei", description: "Controller in one hand, your stack in the other.", price: 4_080_000 },
  character32: {
    name: "Kayo",
    description: "Built the table.",
    price: null,
    adminOnly: true,
  },
};

const chipDesignCosmetics: Cosmetic[] = [
  {
    id: "chip-cobalt",
    slot: "chipDesign",
    name: "Cobalt",
    description: "Deep blue clay, house-standard finish.",
    rarity: "standard",
    price: 0,
    chip: { body: 0x1f3f6e, spot: 0xe6ddcb, inlay: 0x2a5490, ink: 0xf3ece0 },
  },
  {
    id: "chip-crimson",
    slot: "chipDesign",
    name: "Crimson",
    description: "Bright red clay, sharper than the house oxblood.",
    rarity: "standard",
    price: 20_000,
    chip: { body: 0x6e1f2f, spot: 0xe6ddcb, inlay: 0x8a2a40, ink: 0xf3ece0 },
  },
  {
    id: "chip-sable",
    slot: "chipDesign",
    name: "Sable Stripe",
    description: "Black clay, white edge spots -- reads as a stripe from across the felt.",
    rarity: "standard",
    price: 20_000,
    chip: { body: 0x18181a, spot: 0xf0ede4, inlay: 0x232326, ink: 0xf0ede4 },
  },
  {
    id: "chip-blush",
    slot: "chipDesign",
    name: "Blush",
    description: "Bright pink clay -- easy to spot as your small-blind marker.",
    rarity: "standard",
    price: 20_000,
    chip: { body: 0xa8285f, spot: 0xe6ddcb, inlay: 0xc23a74, ink: 0xf3ece0 },
  },
  {
    id: "chip-violet",
    slot: "chipDesign",
    name: "Violet",
    description: "Deep purple clay, pale inserts.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0x3a1f5e, spot: 0xd9c8e6, inlay: 0x4c2a78, ink: 0xf3ece0 },
  },
  {
    id: "chip-jade",
    slot: "chipDesign",
    name: "Jade",
    description: "Cool green clay, a shade brighter than the house felt.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0x1f5e46, spot: 0xd9e6dc, inlay: 0x2a7860, ink: 0xf3ece0 },
  },
  {
    id: "chip-platinum",
    slot: "chipDesign",
    name: "Platinum",
    description: "Bone-white clay, dark edge spots. Rare enough to notice.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0xb9b4a8, spot: 0x2b2b2e, inlay: 0xcfc9ba, ink: 0x1b1b1d },
  },

  {
    id: "chip-champagne-reserve",
    slot: "chipDesign",
    name: "Champagne Reserve",
    description: "Pale gold clay, black inserts. The lightest chip in the Reserve run.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0xd9b969, spot: 0x1c1408, inlay: 0xe8cf8f, ink: 0x1c1408 },
  },
  {
    id: "chip-royal-aureate",
    slot: "chipDesign",
    name: "Royal Aureate",
    description: "Deep gold clay, black edge spots -- the Reserve run's centerpiece.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0xc99a2e, spot: 0x181206, inlay: 0xdaad42, ink: 0x181206 },
  },
  {
    id: "chip-laurel-sovereign",
    slot: "chipDesign",
    name: "Laurel Sovereign",
    description: "Antique gold clay with a warmer cast than house-standard.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0xceab4a, spot: 0x1a1509, inlay: 0xdcbd63, ink: 0x1a1509 },
  },
  {
    id: "chip-amber-high-roller",
    slot: "chipDesign",
    name: "Amber High Roller",
    description: "Bright amber-gold clay, black inserts.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0xd39a2e, spot: 0x1c1306, inlay: 0xe3ad42, ink: 0x1c1306 },
  },
  {
    id: "chip-bronze-trifecta",
    slot: "chipDesign",
    name: "Bronze Trifecta",
    description: "Muted bronze-gold clay, the darkest of the Reserve run.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0xb98a3f, spot: 0x1a1409, inlay: 0xc99e52, ink: 0x1a1409 },
  },
  {
    id: "chip-sunset-ledger",
    slot: "chipDesign",
    name: "Sunset Ledger",
    description: "Warm orange-gold clay, black inserts.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0xd6a13c, spot: 0x1c1407, inlay: 0xe4b654, ink: 0x1c1407 },
  },
  {
    id: "chip-honeycomb-deuce",
    slot: "chipDesign",
    name: "Honeycomb Deuce",
    description: "Bright yellow-gold clay, black inserts.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0xd8b84b, spot: 0x1c1508, inlay: 0xe6cb66, ink: 0x1c1508 },
  },
  {
    id: "chip-imperial-club",
    slot: "chipDesign",
    name: "Imperial Club",
    description: "Saturated gold clay, black edge spots and denomination ink.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0xc9a23a, spot: 0x191305, inlay: 0xdab851, ink: 0x191305 },
  },
  {
    id: "chip-vintage-heart",
    slot: "chipDesign",
    name: "Vintage Heart",
    description: "Aged gold clay, a shade darker than Bronze Trifecta.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0xbd9635, spot: 0x171205, inlay: 0xceaa4c, ink: 0x171205 },
  },
  {
    id: "chip-midas-bolt",
    slot: "chipDesign",
    name: "Midas Bolt",
    description: "The brightest gold in the Reserve run, near-white at the highlight.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0xe0be5c, spot: 0x1e1709, inlay: 0xefd47a, ink: 0x1e1709 },
  },

  {
    id: "chip-neon-lime-strike",
    slot: "chipDesign",
    name: "Neon Lime Strike",
    description: "Near-black clay, lime-green inserts and denomination.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0x101a13, spot: 0x5cff6e, inlay: 0x162016, ink: 0x9dffab },
  },
  {
    id: "chip-acid-green-deuce",
    slot: "chipDesign",
    name: "Acid Green Deuce",
    description: "Near-black clay, a sharper acid-green accent than Lime Strike.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0x0f1a10, spot: 0x8dff3d, inlay: 0x152016, ink: 0xc4ff8d },
  },
  {
    id: "chip-electric-jade-club",
    slot: "chipDesign",
    name: "Electric Jade Club",
    description: "Near-black clay, a cooler jade-green accent.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0x0d1a16, spot: 0x2bffa8, inlay: 0x13221c, ink: 0x8dffd4 },
  },
  {
    id: "chip-emerald-volt-heart",
    slot: "chipDesign",
    name: "Emerald Volt Heart",
    description: "Near-black clay, a mid-tone emerald accent.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0x10190f, spot: 0x4dff6f, inlay: 0x162016, ink: 0xa8ffb8 },
  },
  {
    id: "chip-cyber-mint-facet",
    slot: "chipDesign",
    name: "Cyber Mint Facet",
    description: "Near-black clay, a pale mint-green accent.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0x0d1a17, spot: 0x3dffc4, inlay: 0x13221f, ink: 0x9dffe0 },
  },
  {
    id: "chip-toxic-sevens",
    slot: "chipDesign",
    name: "Toxic Sevens",
    description: "Near-black clay, a yellow-shifted toxic-green accent.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0x121a0d, spot: 0x9dff3d, inlay: 0x182212, ink: 0xceff8d },
  },
  {
    id: "chip-radioactive-nova",
    slot: "chipDesign",
    name: "Radioactive Nova",
    description: "Near-black clay, the brightest accent in the Circuit run.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0x0d1a14, spot: 0x2bffb0, inlay: 0x13221a, ink: 0x8dffdc },
  },
  {
    id: "chip-chartreuse-pulse",
    slot: "chipDesign",
    name: "Chartreuse Pulse",
    description: "Near-black clay, a yellow-green chartreuse accent.",
    rarity: "premium",
    price: 150_000,
    chip: { body: 0x151a0d, spot: 0xc2ff3d, inlay: 0x1e2212, ink: 0xe4ff8d },
  },
  {
    id: "chip-viper-crown",
    slot: "chipDesign",
    name: "Viper Crown",
    description: "Near-black clay, a mid-saturation green accent.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0x0f190f, spot: 0x4dff86, inlay: 0x152016, ink: 0xa8ffc4 },
  },
  {
    id: "chip-laser-emerald-ace",
    slot: "chipDesign",
    name: "Laser Emerald Ace",
    description: "Near-black clay, a deep laser-emerald accent -- the coolest in the Circuit run.",
    rarity: "rare",
    price: 350_000,
    chip: { body: 0x0c1a15, spot: 0x1dffb4, inlay: 0x122220, ink: 0x8dffe4 },
  },
];

export const characterAvatarCosmetics: Cosmetic[] = SEAT_ART_CHARACTERS.map((character) => {
  const offer = characterAvatarOffers[character.id];
  if (!offer) {
    throw new Error(`Seat-art character ${character.id} has no avatar catalog entry.`);
  }
  return {
    id: character.id,
    slot: "avatar",
    name: offer.name,
    description: offer.description,
    rarity: offer.unlock || offer.adminOnly ? "signature" : offer.price ? "rare" : "standard",
    price: offer.price,
    ...(offer.unlock ? { unlock: offer.unlock } : {}),
    ...(offer.adminOnly ? { adminOnly: true } : {}),
  };
});

export const avatarCosmetics: Cosmetic[] = characterAvatarCosmetics;

export const DEFAULT_CARD_BACK = "back-house";
export const DEFAULT_AVATAR_COSMETIC = "character4";

export const cosmetics: Cosmetic[] = [...cardBackCosmetics, ...avatarCosmetics, ...chipDesignCosmetics];

export function cosmeticById(id: string): Cosmetic | null {
  return cosmetics.find((item) => item.id === id) ?? null;
}

export type CardBackArtwork = NonNullable<Cosmetic["art"]>;

export function cardBackArt(id: string | null | undefined): CardBackArtwork {
  const item = typeof id === "string" ? cosmeticById(id) : null;
  if (item?.slot === "cardBack" && item.art) return item.art;
  return cosmeticById(DEFAULT_CARD_BACK)!.art!;
}

const botCardBacks = cardBackCosmetics.filter((item) => item.rarity === "standard");

export function botCardBackFor(position: number): string {
  if (botCardBacks.length === 0) return DEFAULT_CARD_BACK;
  return botCardBacks[position % botCardBacks.length].id;
}

export const botAvatarCosmetics: Cosmetic[] = characterAvatarCosmetics.filter(
  (item) => !item.unlock && !item.adminOnly,
);

/** Items granted to everyone -- free, so never held in the ownership table. */
export function isFreeCosmetic(item: Cosmetic): boolean {
  return item.price === 0;
}

export function isPurchasable(item: Cosmetic): boolean {
  return typeof item.price === "number" && item.price > 0;
}

export const CHIP_DESIGN_DENOMINATIONS = [1, 5, 25, 100] as const;
export type ChipDesignDenomination = (typeof CHIP_DESIGN_DENOMINATIONS)[number];

export interface EquippedCosmetics {
  cardBack: string;
  avatar2d: string;
  chipDesigns: Partial<Record<ChipDesignDenomination, string>>;
}

export const defaultEquipped: EquippedCosmetics = {
  cardBack: DEFAULT_CARD_BACK,
  avatar2d: DEFAULT_AVATAR_COSMETIC,
  chipDesigns: {},
};

export function normalizeEquipped(raw: unknown): EquippedCosmetics {
  const input = (raw ?? {}) as Record<string, unknown>;
  const pick = (value: unknown, fallback: string) => {
    const item = typeof value === "string" ? cosmeticById(value) : null;
    return item && item.slot === "avatar" ? item.id : fallback;
  };
  const rawChipDesigns = (input.chipDesigns ?? {}) as Record<string, unknown>;
  const chipDesigns: Partial<Record<ChipDesignDenomination, string>> = {};
  for (const denomination of CHIP_DESIGN_DENOMINATIONS) {
    const value = rawChipDesigns[String(denomination)];
    const item = typeof value === "string" ? cosmeticById(value) : null;
    if (item?.slot === "chipDesign") chipDesigns[denomination] = item.id;
  }
  return {
    cardBack: cosmeticById(String(input.cardBack ?? ""))?.slot === "cardBack"
      ? String(input.cardBack)
      : DEFAULT_CARD_BACK,
    avatar2d: pick(input.avatar2d, DEFAULT_AVATAR_COSMETIC),
    chipDesigns,
  };
}

export function chipDesignMaterial(id: string | null | undefined): ChipMaterial | null {
  const item = typeof id === "string" ? cosmeticById(id) : null;
  return item?.slot === "chipDesign" && item.chip ? item.chip : null;
}

const botChipDesignCosmetics: Cosmetic[] = chipDesignCosmetics.filter((item) => !item.unlock);

export function botChipDesignsFor(identity: number): Partial<Record<ChipDesignDenomination, string>> {
  if (botChipDesignCosmetics.length === 0) return {};
  const design = botChipDesignCosmetics[identity % botChipDesignCosmetics.length].id;
  const assigned: Partial<Record<ChipDesignDenomination, string>> = {};
  for (const denomination of CHIP_DESIGN_DENOMINATIONS) assigned[denomination] = design;
  return assigned;
}
