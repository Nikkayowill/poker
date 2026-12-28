/** Everything a harvest or a machine can put on a player's shelf, and what each sells for. */

import {
  STACKACRES_ITEMS,
  STACKACRES_ITEM_CATALOGUE,
  itemLabel,
  itemSellPrice as stackAcresItemSellPrice,
  isStackAcresItem,
  type StackAcresItem,
} from "./items";
import { FISH, FISH_SPECIES, isFishSpecies, type FishSpecies } from "./fishing";

export const MACHINE_RAW_ITEMS = [
  ...FISH_SPECIES, "meat", "prime_venison", "pelt", "hunting_tag", "wood", "stone", "straw",
] as const;
export const MACHINE_PROCESSED_ITEMS = [
  "flour",
  "cheese",
  "cloth",
  "cake",
  "bread",
  "stew",
  "salad",
  "cattle_feed",
  "biscuits",
  "pot_pie",
  "coleslaw",
  "wool_blanket",
  "meat_pie",
  "venison_stew",
  "cured_pelt",
  "fish_fry",
  "fish_chowder",
  "catfish_stew",
] as const;

export type MachineRawItem = (typeof MACHINE_RAW_ITEMS)[number];

export interface MaterialCost {
  readonly item: MachineRawItem;
  readonly quantity: number;
}
export type MachineProcessedItem = (typeof MACHINE_PROCESSED_ITEMS)[number];

export type MachineItemId = StackAcresItem | MachineRawItem | MachineProcessedItem;

const MACHINE_ITEM_IDS: readonly MachineItemId[] = [
  "wheat",
  ...MACHINE_RAW_ITEMS,
  ...MACHINE_PROCESSED_ITEMS,
];

export const ALL_MACHINE_ITEM_IDS: readonly MachineItemId[] = [
  ...STACKACRES_ITEMS,
  ...MACHINE_ITEM_IDS,
];

function isMachineRawItem(value: string): value is MachineRawItem {
  return (MACHINE_RAW_ITEMS as readonly string[]).includes(value);
}

export function isMachineProcessedItem(value: string): value is MachineProcessedItem {
  return (MACHINE_PROCESSED_ITEMS as readonly string[]).includes(value);
}

export function isMachineItem(value: string): value is MachineItemId {
  return isStackAcresItem(value) || isMachineRawItem(value) || isMachineProcessedItem(value);
}

interface MachineItemDef {
  label: string;
  plural: string;
  icon: string;
  /** A made good sells for at most 1.15x what its inputs sell for raw, and never for less; recipes.test.ts pins it. */
  sellPrice: number;
}

/** A fish's name is the same for one or a dozen. */
function fishItem(species: FishSpecies, sellPrice: number): MachineItemDef {
  const { label } = FISH[species];
  return { label, plural: label, icon: `ico-fish-${species}`, sellPrice };
}

export const MACHINE_ITEM_CATALOGUE: Readonly<
  Record<MachineRawItem | MachineProcessedItem, MachineItemDef>
> = {
  // Common, uncommon, rare, legendary -- see ./fishing.ts's CAST_RARITY for the odds.
  // Cut 5x on 2026-10-05: one instant Stew is ten casts, and at the old
  // prices that turned about 10 Gold of crops into about 720 Gold of fish.
  // Fish of one rarity sell for about the same, so more kinds of fish never
  // makes a cast worth more (fishing.test.ts pins what a cast is worth).
  bluegill: fishItem("bluegill", 3),
  perch: fishItem("perch", 3),
  trout: fishItem("trout", 9),
  bass: fishItem("bass", 9),
  carp: fishItem("carp", 8),
  walleye: fishItem("walleye", 10),
  catfish: fishItem("catfish", 26),
  pike: fishItem("pike", 24),
  eel: fishItem("eel", 22),
  koi: fishItem("koi", 36),
  sturgeon: fishItem("sturgeon", 80),
  herring: fishItem("herring", 3),
  mackerel: fishItem("mackerel", 3),
  flounder: fishItem("flounder", 9),
  striped_bass: fishItem("striped_bass", 10),
  snapper: fishItem("snapper", 25),
  pufferfish: fishItem("pufferfish", 7),
  squid: fishItem("squid", 9),
  tuna: fishItem("tuna", 27),
  marlin: fishItem("marlin", 85),
  // What a clean harvest brings home (./hunting.ts). Priced so a deer or boar
  // taken with a Hunting Tag (50 Gold, ./hunting-tags.ts) comes out a little
  // ahead on average, with the weekly tag cap holding the total down. Rabbit
  // meat needs no tag and is worth just one piece a stalk.
  meat: { label: "Game Meat", plural: "Game Meat", icon: "ico-meat", sellPrice: 10 },
  prime_venison: { label: "Prime Venison", plural: "Prime Venison", icon: "ico-venison", sellPrice: 18 },
  pelt: { label: "Clean Pelt", plural: "Clean Pelts", icon: "ico-pelt", sellPrice: 14 },
  hunting_tag: { label: "Hunting Tag", plural: "Hunting Tags", icon: "ico-huntingtag", sellPrice: 0 },
  wood: { label: "Wood", plural: "Wood", icon: "ico-wood", sellPrice: 3 },
  stone: { label: "Stone", plural: "Stone", icon: "ico-stone", sellPrice: 6 },
  straw: { label: "Straw", plural: "Straw", icon: "ico-straw", sellPrice: 0 },
  flour: { label: "Flour", plural: "Flour", icon: "ico-flour", sellPrice: 24 },
  cheese: { label: "Cheese", plural: "Cheese", icon: "ico-cheese", sellPrice: 400 },
  cloth: { label: "Cloth", plural: "Cloth", icon: "ico-cloth", sellPrice: 170 },
  cake: { label: "Cake", plural: "Cakes", icon: "ico-dish-cake", sellPrice: 190 },
  bread: { label: "Bread", plural: "Bread", icon: "ico-dish-bread", sellPrice: 13 },
  stew: { label: "Hearty Stew", plural: "Hearty Stew", icon: "ico-dish-stew", sellPrice: 14 },
  salad: { label: "Garden Salad", plural: "Garden Salads", icon: "ico-dish-salad", sellPrice: 9 },
  cattle_feed: { label: "Cattle Feed", plural: "Cattle Feed", icon: "ico-corn", sellPrice: 8 },
  biscuits: { label: "Biscuit", plural: "Biscuits", icon: "ico-dish-biscuits", sellPrice: 16 },
  pot_pie: { label: "Pot Pie", plural: "Pot Pies", icon: "ico-dish-pot_pie", sellPrice: 36 },
  coleslaw: { label: "Coleslaw", plural: "Coleslaw", icon: "ico-dish-coleslaw", sellPrice: 10 },
  wool_blanket: { label: "Wool Blanket", plural: "Wool Blankets", icon: "ico-cloth", sellPrice: 380 },
  meat_pie: { label: "Hearty Meat Pie", plural: "Hearty Meat Pies", icon: "ico-dish-meat_pie", sellPrice: 52 },
  venison_stew: { label: "Venison Stew", plural: "Venison Stew", icon: "ico-dish-venison_stew", sellPrice: 47 },
  cured_pelt: { label: "Cured Pelt", plural: "Cured Pelts", icon: "ico-curedpelt", sellPrice: 16 },
  fish_fry: { label: "Fish Fry", plural: "Fish Fry", icon: "ico-dish-fish_fry", sellPrice: 37 },
  fish_chowder: { label: "Fish Chowder", plural: "Fish Chowder", icon: "ico-dish-fish_chowder", sellPrice: 25 },
  catfish_stew: { label: "Catfish Stew", plural: "Catfish Stew", icon: "ico-dish-catfish_stew", sellPrice: 40 },
};

export const FRESH_SUPPLY_CROPS = [
  "broccoli",
  "pepper",
  "bell_pepper",
  "celery",
  "green_bean",
  "tomato",
  "eggplant",
] as const satisfies readonly StackAcresItem[];

export function machineItemSellPrice(item: MachineItemId): number {
  if (isStackAcresItem(item)) return stackAcresItemSellPrice(item);
  return MACHINE_ITEM_CATALOGUE[item].sellPrice;
}

export function machineItemIcon(item: MachineItemId): string {
  if (isStackAcresItem(item)) return STACKACRES_ITEM_CATALOGUE[item].icon;
  return MACHINE_ITEM_CATALOGUE[item].icon;
}

export function machineItemNoun(item: MachineItemId, quantity: number): string {
  const def = isStackAcresItem(item) ? STACKACRES_ITEM_CATALOGUE[item] : MACHINE_ITEM_CATALOGUE[item];
  return quantity === 1 ? def.label : def.plural;
}

export function machineItemLabel(item: MachineItemId, quantity: number): string {
  if (isStackAcresItem(item)) return itemLabel(item, quantity);
  const def = MACHINE_ITEM_CATALOGUE[item];
  return `${quantity.toLocaleString()} ${quantity === 1 ? def.label : def.plural}`;
}

export function machineItemPlural(item: MachineItemId): string {
  return isStackAcresItem(item) ? STACKACRES_ITEM_CATALOGUE[item].plural : MACHINE_ITEM_CATALOGUE[item].plural;
}

export function machineItemPurpose(item: MachineItemId): string {
  if (item === "wood" || item === "stone") return "Building material — keep some for farm upgrades.";
  if (item === "straw") return "Farm material — keep it for coop and animal bedding.";
  if (item === "bluegill") return "Fry it at the stew pot, fill a supply order, or give it as a gift.";
  if (item === "trout") return "Cook it into chowder, fill a supply order, or give it as a gift.";
  if (item === "catfish") return "Stew it at the stew pot, fill a supply order, or give it as a gift.";
  if (isFishSpecies(item)) return "Sell it at the general store, or give it as a gift.";
  if ((FRESH_SUPPLY_CROPS as readonly string[]).includes(item)) return "Fresh produce for Market and shelter supply orders, or a gift.";
  if (item === "meat" || item === "prime_venison") return "From a clean harvest in the Deep Woods. Cook it, ship it or sell it.";
  if (item === "pelt") return "A clean pelt. Cure it at the kitchen counter, or sell it.";
  if (item === "hunting_tag") return "Lets you take one head of big game: deer, boar, elk or bear.";
  if (isMachineProcessedItem(item)) return "Use in recipes or town orders, or sell it in town.";
  return "Use in recipes, animal care, gifts, or town orders.";
}
