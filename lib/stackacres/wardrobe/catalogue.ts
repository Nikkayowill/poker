/** Keep legacy selections and unlocks alongside the individually fitted LPC pieces. */
import generated from "@/public/stackacres-td/wardrobe/catalogue.json";
import { LPC_CATALOGUE } from "./lpc/convert";
import { INDIVIDUAL_SLOTS, type WardrobeCatalogue, type WardrobeSlot } from "./types";

const legacy = generated as WardrobeCatalogue;
const available = new Set<string>(["hair", "hat", ...INDIVIDUAL_SLOTS]);
export const WARDROBE_CATALOGUE: WardrobeCatalogue = {
  ...legacy,
  colours: { ...legacy.colours, ...LPC_CATALOGUE.colours },
  items: [
    ...legacy.items,
    ...LPC_CATALOGUE.items.filter(item => available.has(item.slot)).map(item => ({ ...item, slot: item.slot as WardrobeSlot, price: null })),
  ],
};
