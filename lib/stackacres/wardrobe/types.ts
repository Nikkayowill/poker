/** The farmer's look: what the player picked at the mirror, as catalogue ids. */

export type WardrobeBody = "male" | "female";

const CORE_SLOTS = ["skin", "eyes", "hair", "outfit", "hat"] as const;
export const INDIVIDUAL_SLOTS = ["top", "bottom", "shoes", "beard", "glasses", "neck"] as const;
export const WARDROBE_SLOTS = [...CORE_SLOTS, ...INDIVIDUAL_SLOTS] as const;
export type WardrobeSlot = (typeof WARDROBE_SLOTS)[number];

export const OPTIONAL_SLOTS: readonly WardrobeSlot[] = ["hat", ...INDIVIDUAL_SLOTS];

export interface WardrobePick {
  readonly item: string | null;
  readonly colour: string | null;
}

export interface FarmerLook {
  readonly body: WardrobeBody;
  readonly picks: Readonly<Record<(typeof CORE_SLOTS)[number], WardrobePick> & Partial<Record<(typeof INDIVIDUAL_SLOTS)[number], WardrobePick>>>;
}

export const OUTFIT_SLOTS = 4;

export interface FarmerWardrobeState {
  readonly look: FarmerLook;
  readonly outfits: readonly (FarmerLook | null)[];
}

interface WardrobeColour {
  readonly id: string;
  readonly label: string;
  readonly swatch: string;
}

export interface WardrobeItem {
  readonly id: string;
  readonly slot: WardrobeSlot;
  readonly label: string;
  readonly bodies: readonly WardrobeBody[];
  readonly colours: readonly string[];
  readonly price: number | null;
  /** LPC layers with a tint ramp also accept a custom #rrggbb swatch. */
  readonly tint?: boolean;
  /** Never sold: only Town Revival gives it (./earned.ts). */
  readonly earned?: boolean;
}

export interface WardrobeCatalogue {
  readonly version: number;
  /** Duplicate LPC preview IDs that now use the original unlocked piece. */
  readonly aliases?: Readonly<Record<string, string>>;
  readonly items: readonly WardrobeItem[];
  readonly colours: Readonly<Record<string, WardrobeColour>>;
  readonly defaultLook: FarmerLook;
}
