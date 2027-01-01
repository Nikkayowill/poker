import data from "@/public/stackacres-td/wardrobe/lpc/catalogue.json";
import { colourAllowed } from "./look";
import type { FarmerLook as SavedLook } from "../types";
import type { FarmerLook, WardrobeCatalogue, WardrobeSlot } from "./types";

export const LPC_CATALOGUE = data as WardrobeCatalogue;

export const LPC_PIECES: Readonly<Record<string, string>> = {
  "outfit-dungarees": "torso_aprons_overalls", "outfit-braces": "torso_aprons_suspenders",
  "outfit-vest": "torso_clothes_longsleeve2_buttoned", "outfit-laborer": "torso_clothes_longsleeve2_polo",
  "hair-short": "hair_plain", "hair-long": "hair_long_straight",
  "hair-tuft": "hair_cowlick", "hair-unkept": "hair_messy", "hair-balding": "hair_balding",
  "hat-straw-hat": "hat_cap_bonnie", "hat-bamboo-hat": "hat_cap_cavalier",
  "hat-gas-mask": "hat_hood_cloth",
};
const legacyColors: Record<string, string> = {
  "skin-fair": "skin:light", "skin-light": "skin:amber", "skin-tan": "skin:taupe",
  "skin-olive": "skin:olive", "skin-deep": "skin:bronze", "skin-brown": "skin:brown",
  "skin-dark": "skin:black", "eye-orange": "eye:brown", "hair-blonde-ash": "hair:sandy",
  "hair-brown-ash": "hair:chestnut", "hair-brown-dark": "hair:dark_brown",
  "hair-brown-hazel": "hair:chestnut", "hair-brown-light": "hair:light_brown",
  "hair-orange": "hair:carrot", "cloth-violet": "cloth:purple", "cloth-cyan": "cloth:teal",
  "cloth-brown-light": "cloth:tan", "cloth-brown-dull": "cloth:walnut"
};

export function lpcColour(id: string, colour: string): string {
  if (id === "hat-straw-hat" && colour === "cloth-green") return "cloth:tan";
  if (id === "outfit-dungarees" && colour === "cloth-black") return "cloth:blue";
  return legacyColors[colour] ?? colour.replace("-", ":");
}

function pick(body: FarmerLook["body"], slot: WardrobeSlot, id: string, color: string | null) {
  const item = LPC_CATALOGUE.items.find(candidate =>
    candidate.id === id && candidate.slot === slot && candidate.bodies.includes(body));
  if (!item) return LPC_CATALOGUE.defaultLook.picks[slot];
  const requested = color && lpcColour(id, color);
  return { item: id, colour: colourAllowed(item, requested) ? requested : item.colours[0] ?? null };
}

/** Translate existing outfit IDs for rendering. Saved IDs and cosmetic ownership stay valid. */
export function toLpcLook(look: SavedLook): FarmerLook {
  const { body, picks } = look;
  const outfit = picks.outfit.item ?? "outfit-dungarees";
  const colour = picks.outfit.colour && lpcColour(outfit, picks.outfit.colour);
  const classic = outfit === "outfit-dungarees";
  const over = classic || outfit === "outfit-braces" ? LPC_PIECES[outfit] : null;
  const shirt = over ? "torso_clothes_longsleeve" : LPC_PIECES[outfit];
  const hat = picks.hat.item;
  const result = {
    ...LPC_CATALOGUE.defaultLook.picks,
    skin: pick(body, "skin", "skin", picks.skin.colour),
    eyes: pick(body, "eyes", "eyes", picks.eyes.colour),
    hair: pick(body, "hair", LPC_PIECES[picks.hair.item ?? ""] ?? picks.hair.item ?? "hair_plain", picks.hair.colour),
    hat: hat ? pick(body, "hat", LPC_PIECES[hat] ?? hat,
      picks.hat.colour && lpcColour(hat, picks.hat.colour)) : { item: null, colour: null },
    top: pick(body, "top", shirt, classic ? "cloth:forest" : colour),
    over: over ? pick(body, "over", over, colour) : { item: null, colour: null },
  };
  for (const slot of ["top", "bottom", "shoes", "beard", "glasses", "neck"] as const) {
    const override = picks[slot];
    if (!override?.item) continue;
    result[slot] = pick(body, slot, override.item, override.colour);
  }
  if (picks.top?.item || picks.bottom?.item) result.over = { item: null, colour: null };
  return { body, picks: result };
}
