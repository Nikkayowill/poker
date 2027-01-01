import data from "@/public/stackacres-td/wardrobe/lpc/catalogue.json";
import type { FarmerLook as SavedLook } from "../types";
import type { FarmerLook, WardrobeCatalogue, WardrobeSlot } from "./types";

export const LPC_CATALOGUE = data as WardrobeCatalogue;

const legacyHair: Record<string, string> = {
  "hair-short": "hair_plain", "hair-long": "hair_long_straight",
  "hair-tuft": "hair_cowlick", "hair-unkept": "hair_messy", "hair-balding": "hair_balding",
};
const legacyHats: Record<string, string> = {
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

function pick(body: FarmerLook["body"], slot: WardrobeSlot, id: string, color: string | null) {
  const item = LPC_CATALOGUE.items.find(candidate =>
    candidate.id === id && candidate.slot === slot && candidate.bodies.includes(body));
  if (!item) return LPC_CATALOGUE.defaultLook.picks[slot];
  const requested = color && (legacyColors[color] ?? color.replace("-", ":"));
  return { item: id, colour: requested && item.colours.includes(requested) ? requested : item.colours[0] ?? null };
}

/** Translate existing outfit IDs for rendering. Saved IDs and cosmetic ownership stay valid. */
export function toLpcLook(look: SavedLook): FarmerLook {
  const { body, picks } = look;
  const outfit = picks.outfit.item;
  const colour = picks.outfit.colour;
  const classic = outfit === "outfit-dungarees";
  const shirt = outfit === "outfit-vest" ? "torso_clothes_longsleeve2_buttoned" :
    outfit === "outfit-laborer" ? "torso_clothes_longsleeve2_polo" : "torso_clothes_longsleeve";
  const over = classic ? "torso_aprons_overalls" :
    outfit === "outfit-braces" ? "torso_aprons_suspenders" : null;
  const hat = picks.hat.item;
  const result = {
    ...LPC_CATALOGUE.defaultLook.picks,
    skin: pick(body, "skin", "skin", picks.skin.colour),
    eyes: pick(body, "eyes", "eyes", picks.eyes.colour),
    hair: pick(body, "hair", legacyHair[picks.hair.item ?? ""] ?? picks.hair.item ?? "hair_plain", picks.hair.colour),
    hat: hat ? pick(body, "hat", legacyHats[hat] ?? hat,
      hat === "hat-straw-hat" && picks.hat.colour === "cloth-green" ? "cloth:tan" : picks.hat.colour) : { item: null, colour: null },
    top: pick(body, "top", shirt, classic ? "cloth:forest" : colour),
    over: over ? pick(body, "over", over, colour === "cloth-black" ? "cloth:blue" : colour) : { item: null, colour: null },
  };
  for (const slot of ["top", "bottom", "shoes", "beard", "glasses", "neck"] as const) {
    const override = picks[slot];
    if (!override?.item) continue;
    result[slot] = pick(body, slot, override.item, override.colour);
  }
  if (picks.top?.item || picks.bottom?.item) result.over = { item: null, colour: null };
  return { body, picks: result };
}
