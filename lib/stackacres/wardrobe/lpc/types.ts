/** The LPC bake catalogue and its native outfit selections. */

export type WardrobeBody = "male" | "female";

/** The parts a look is made of, in the order the editor shows them. */
export const WARDROBE_SLOTS = ["skin", "eyes", "hair", "beard", "hat", "glasses", "neck", "top", "over", "bottom", "shoes"] as const;
export type WardrobeSlot = (typeof WARDROBE_SLOTS)[number];

/** Slots a look may leave empty. */
export const OPTIONAL_SLOTS: readonly WardrobeSlot[] = ["beard", "hat", "glasses", "neck", "over"];

/** One pick: an item and the colour it is worn in, a catalogue colour id or a "#rrggbb" the item allows. `item` null is "none" for an optional slot. */
export interface WardrobePick {
  readonly item: string | null;
  readonly colour: string | null;
}

export interface FarmerLook {
  readonly body: WardrobeBody;
  readonly picks: Readonly<Record<WardrobeSlot, WardrobePick>>;
}

/** One colour a catalogue item can be worn in. */
export interface WardrobeColour {
  readonly id: string;
  readonly label: string;
  /** The swatch the editor shows, "#rrggbb". */
  readonly swatch: string;
}

/** One pickable item. */
export interface WardrobeItem {
  readonly id: string;
  readonly slot: WardrobeSlot;
  readonly label: string;
  /** Which bodies it is drawn for. */
  readonly bodies: readonly WardrobeBody[];
  /** Colour ids it can be worn in; the first is its default. Empty for items with fixed colours. */
  readonly colours: readonly string[];
  /** Can also be worn in any colour the player picks ("#rrggbb"), not only the ones in `colours`. */
  readonly tint?: boolean;
  /** Null: free to everyone. A number: Gold to buy it once, after which it is owned. */
  readonly price: number | null;
}

/** The generated catalogue (public/stackacres-td/wardrobe/catalogue.json), as the app reads it. */
export interface WardrobeCatalogue {
  readonly version: number;
  readonly items: readonly WardrobeItem[];
  /** Colour ids by palette, e.g. skin, hair, eye, cloth. */
  readonly colours: Readonly<Record<string, WardrobeColour>>;
  /** Today's farmer, exactly. */
  readonly defaultLook: FarmerLook;
}
