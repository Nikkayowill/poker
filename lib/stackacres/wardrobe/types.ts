/** The farmer's look: what the player picked at the mirror, as catalogue ids. */

export type WardrobeBody = "male" | "female";

export const WARDROBE_SLOTS = ["skin", "eyes", "hair", "outfit", "hat"] as const;
export type WardrobeSlot = (typeof WARDROBE_SLOTS)[number];

export const OPTIONAL_SLOTS: readonly WardrobeSlot[] = ["hat"];

export interface WardrobePick {
  readonly item: string | null;
  readonly colour: string | null;
}

export interface FarmerLook {
  readonly body: WardrobeBody;
  readonly picks: Readonly<Record<WardrobeSlot, WardrobePick>>;
}

export const OUTFIT_SLOTS = 4;

export interface FarmerWardrobeState {
  readonly look: FarmerLook;
  readonly outfits: readonly (FarmerLook | null)[];
}

export interface WardrobeColour {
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
  /** Never sold: only Town Revival gives it (./earned.ts). */
  readonly earned?: boolean;
}

export interface WardrobeCatalogue {
  readonly version: number;
  readonly items: readonly WardrobeItem[];
  readonly colours: Readonly<Record<string, WardrobeColour>>;
  readonly defaultLook: FarmerLook;
}
