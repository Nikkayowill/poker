/** Keep legacy selections and unlocks alongside the individually fitted LPC pieces. */
import generated from "@/public/stackacres-td/wardrobe/catalogue.json";
import { LPC_CATALOGUE, LPC_PIECES } from "./lpc/convert";
import { INDIVIDUAL_SLOTS, type WardrobeCatalogue, type WardrobeSlot } from "./types";

const legacy = generated as WardrobeCatalogue;
const available = new Set<string>(["hair", "hat", ...INDIVIDUAL_SLOTS]);
// Each piece has one picker entry. Keep the old ID, price and unlock when a piece already existed.
const mapped = new Set(Object.values(LPC_PIECES));
export const WARDROBE_CATALOGUE: WardrobeCatalogue = {
  ...legacy,
  aliases: Object.fromEntries(Object.entries(LPC_PIECES)
    .filter(([, native]) => LPC_CATALOGUE.items.some(item => item.id === native && available.has(item.slot)))
    .map(([id, native]) => [native, id])),
  colours: { ...legacy.colours, ...LPC_CATALOGUE.colours },
  items: [
    ...legacy.items.map(item => {
      const native = LPC_CATALOGUE.items.find(candidate => candidate.id === (LPC_PIECES[item.id] ?? item.id));
      if (!native) throw new Error(`Missing LPC piece for ${item.id}`);
      return { ...item, label: native.label, colours: [...native.colours, ...item.colours], tint: native.tint };
    }),
    ...LPC_CATALOGUE.items
      .filter(item => available.has(item.slot) && !mapped.has(item.id))
      .map(item => ({ ...item, slot: item.slot as WardrobeSlot, price: null })),
  ],
};
