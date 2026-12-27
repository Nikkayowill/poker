/**
 * The whole inventory item space: everything a harvest or a
 * machine can put in a player's shelf, and what each sells for.
 *
 * THIS USED TO BE A SEPARATE ITEM SPACE FROM ./items.ts, on purpose: harvest
 * used to pay Gold automatically, and an item sitting here never carried a
 * Gold value of its own. Harvest no longer pays Gold at all -- see
 * lib/server/stackacres-service.ts's `harvestStackAcres` -- so every
 * `StackAcresItem` (eggs, wool, milk, all 22 crops) IS an inventory item now,
 * and the two spaces are one. `StackAcresItem` stays the narrower type where
 * a module only ever deals with what a unit yields (./harvest.ts);
 * `MachineItemId` below is the wider one a recipe, the inventory itself, or
 * the Sell action needs.
 *
 * WHEAT remains the shared crop/grain item for compatibility. Its harvest also
 * produces Straw as a farm-material byproduct. What is left in `MACHINE_RAW_ITEMS` is the
 * pond's three catchable fish (./fishing.ts), meat, pelt, wood and stone:
 * caught, hunted or chopped rather than grown or crafted, with nothing
 * consuming them either.
 *
 * Every item here, crafted or raw, sells at any time through
 * `sellStackAcresItem`, to the one townsperson who buys it
 * (./town-buyers.ts). A Town Board order (./contracts.ts) pays a little more
 * per unit for the goods it asks for.
 */

import {
  STACKACRES_ITEMS,
  STACKACRES_ITEM_CATALOGUE,
  itemLabel,
  itemSellPrice as stackAcresItemSellPrice,
  isStackAcresItem,
  type StackAcresItem,
} from "./items";
import { FISH, FISH_SPECIES, isFishSpecies, type FishSpecies } from "./fishing";

/** Wheat, the pond's three catchable fish, and what a stalk in the Oak's
 *  brush brings back: nothing crafted, nothing harvested off a stocked unit
 *  either -- see this file's header. Game meat, pelts and the Hunting Tag join them: hunted
 *  or bought, not grown, though the kitchen now cooks the meat. Wood
 *  and Stone join the bucket the same way again: chopped/mined, not grown or
 *  crafted, and each is a required building material
 *  (./machines.ts's `woodCost`/`stoneCost`) rather than something a recipe
 *  consumes. */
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

/**
 * A gathered material a purchase spends alongside its Gold.
 *
 * One shape for every buyer, and it lives here because this file owns the
 * item ids and imports nothing: a machine (./machines.ts) and a pen slot
 * (./catalogue.ts) cost the same kind of thing, and the service spends both
 * through one helper so they cannot drift.
 */
export interface MaterialCost {
  readonly item: MachineRawItem;
  readonly quantity: number;
}
export type MachineProcessedItem = (typeof MACHINE_PROCESSED_ITEMS)[number];

/** Every item that can sit in the shared inventory: what a unit yields, plus
 *  wheat, plus whatever a recipe makes. */
export type MachineItemId = StackAcresItem | MachineRawItem | MachineProcessedItem;

export const MACHINE_ITEM_IDS: readonly MachineItemId[] = [
  "wheat",
  ...MACHINE_RAW_ITEMS,
  ...MACHINE_PROCESSED_ITEMS,
];

/** Every `MachineItemId` there is: every `StackAcresItem` plus `MACHINE_ITEM_IDS`.
 *  For schema validation that has to accept the WHOLE inventory space (the
 *  Sell action) -- existing narrower call sites (gifts) keep using `MACHINE_ITEM_IDS` itself, since raw crops and
 *  eggs were never valid there. */
export const ALL_MACHINE_ITEM_IDS: readonly MachineItemId[] = [
  ...STACKACRES_ITEMS,
  ...MACHINE_ITEM_IDS,
];

export function isMachineRawItem(value: string): value is MachineRawItem {
  return (MACHINE_RAW_ITEMS as readonly string[]).includes(value);
}

export function isMachineProcessedItem(value: string): value is MachineProcessedItem {
  return (MACHINE_PROCESSED_ITEMS as readonly string[]).includes(value);
}

/** Whether `value` is any inventory item at all: a harvested StackAcresItem,
 *  wheat, or a crafted good. */
export function isMachineItem(value: string): value is MachineItemId {
  return isStackAcresItem(value) || isMachineRawItem(value) || isMachineProcessedItem(value);
}

export interface MachineItemDef {
  label: string;
  plural: string;
  /** Name of a vector painter in stackacres-art.ts, same convention as
   *  StackAcresItemDef.icon in ./items.ts -- kept a plain string so this file
   *  stays free of a components/ import. */
  icon: string;
  /**
   * What one sells for, in Gold, through the Sell action.
   *
   * A MADE GOOD SELLS FOR AT MOST 1.15x WHAT ITS INPUTS SELL FOR RAW
   * (recipeRawGoldValue in ./recipes.ts, pinned by a test), and never for
   * less. The farm's money is raw goods sold in bulk in town: grain, eggs,
   * cream and wool. Processing is a small convenience, not the income
   * (2026-10-02 economy rebase). A Town Board order still pays a little more
   * per unit than selling does (./contracts.ts).
   */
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
  // A shot in the heart of the green band on deer or boar.
  prime_venison: { label: "Prime Venison", plural: "Prime Venison", icon: "ico-venison", sellPrice: 18 },
  // One from each clean deer or boar.
  pelt: { label: "Clean Pelt", plural: "Clean Pelts", icon: "ico-pelt", sellPrice: 14 },
  // Bought at the Supply Store and spent on a clean deer or boar harvest. It
  // is a licence, not goods: nobody buys it, so it sells for nothing.
  hunting_tag: { label: "Hunting Tag", plural: "Hunting Tags", icon: "ico-huntingtag", sellPrice: 0 },
  // Chopped off the Homestead's own treeline (./wood.ts). Priced low and
  // deliberately: Wood's real job is being spent on machine placement
  // (./machines.ts's `MachineDef.woodCost`), not being sold -- a Sell price
  // this low means selling surplus Wood is never a better trade than banking
  // it for the next machine, the same "the material use is the important
  // door" posture this feature's own design brief states.
  wood: { label: "Wood", plural: "Wood", icon: "ico-wood", sellPrice: 3 },
  // Mined off a Mine boulder (./stone-nodes.ts). Priced low like Wood, on
  // purpose: Stone's real job is being spent on the Preserves Cellar and Feed
  // Silo (./machines.ts), and a cheap sell keeps building always the better
  // trade than cashing it in raw.
  stone: { label: "Stone", plural: "Stone", icon: "ico-stone", sellPrice: 6 },
  straw: { label: "Straw", plural: "Straw", icon: "ico-straw", sellPrice: 0 },
  // Every price below is at most 1.15x what its inputs sell for raw (see the
  // `sellPrice` doc above). Ground from three Wheat at 7.
  flour: { label: "Flour", plural: "Flour", icon: "ico-flour", sellPrice: 24 },
  // Three Milk at 120.
  cheese: { label: "Cheese", plural: "Cheese", icon: "ico-cheese", sellPrice: 400 },
  // Four Fleeces at 40.
  cloth: { label: "Cloth", plural: "Cloth", icon: "ico-cloth", sellPrice: 170 },
  // Two Eggs, a Milk and a Flour: 168 raw.
  cake: { label: "Cake", plural: "Cakes", icon: "ico-cake", sellPrice: 190 },
  // The house kitchen's food is mainly for energy (./energy.ts), so it sells
  // for little more than what went in. No bread art yet: it borrows the wheat icon.
  bread: { label: "Bread", plural: "Bread", icon: "ico-wheat", sellPrice: 13 },
  // Borrows the potato icon.
  stew: { label: "Hearty Stew", plural: "Hearty Stew", icon: "ico-potato", sellPrice: 14 },
  // Borrows the lettuce icon.
  salad: { label: "Garden Salad", plural: "Garden Salads", icon: "ico-lettuce", sellPrice: 9 },
  // Ground from corn for cattle (./feeding.ts), four to a corn. Priced as
  // feed, not as a way to sell corn. Borrows the corn icon.
  cattle_feed: { label: "Cattle Feed", plural: "Cattle Feed", icon: "ico-corn", sellPrice: 8 },
  // Two Flour and an Egg make four: 60 raw, 15 a biscuit. Borrows the wheat icon.
  biscuits: { label: "Biscuit", plural: "Biscuits", icon: "ico-wheat", sellPrice: 16 },
  // A Flour, two Potatoes, a Carrot and an Onion: 33 raw. Borrows the potato icon.
  pot_pie: { label: "Pot Pie", plural: "Pot Pies", icon: "ico-potato", sellPrice: 36 },
  // Two Cabbages and a Carrot: 9 raw. Borrows the cabbage icon.
  coleslaw: { label: "Coleslaw", plural: "Coleslaw", icon: "ico-cabbage", sellPrice: 10 },
  // Two Cloth at 170: 340 raw. Borrows the cloth icon.
  wool_blanket: { label: "Wool Blanket", plural: "Wool Blankets", icon: "ico-cloth", sellPrice: 380 },
  // Flour, two Game Meat, a Potato and an Onion: 47 raw. Borrows the potato icon.
  meat_pie: { label: "Hearty Meat Pie", plural: "Hearty Meat Pies", icon: "ico-potato", sellPrice: 52 },
  // A Prime Venison, a Game Meat, two Potatoes, two Carrots and an Onion: 42 raw. Borrows the potato icon.
  venison_stew: { label: "Venison Stew", plural: "Venison Stew", icon: "ico-potato", sellPrice: 47 },
  // One Clean Pelt, cured at the counter: 14 raw.
  cured_pelt: { label: "Cured Pelt", plural: "Cured Pelts", icon: "ico-curedpelt", sellPrice: 16 },
  // Three Bluegill and a Flour at the stew pot: 33 raw.
  fish_fry: { label: "Fish Fry", plural: "Fish Fry", icon: "ico-fish-bluegill", sellPrice: 37 },
  // Two Trout, two Potatoes and an Onion: 22 raw.
  fish_chowder: { label: "Fish Chowder", plural: "Fish Chowder", icon: "ico-fish-trout", sellPrice: 25 },
  // A Catfish, two Potatoes, an Onion and a Carrot: 35 raw.
  catfish_stew: { label: "Catfish Stew", plural: "Catfish Stew", icon: "ico-fish-catfish", sellPrice: 40 },
  // None of these has its own art yet, so each borrows its main crop's or fish's icon.
};

/** The tier-2 and tier-3 crops with no recipe since the 2026-12-06 dish cut. Their use is the
 *  grocery and shelter supply orders (./contracts.ts) and gifts (./friendship.ts). */
export const FRESH_SUPPLY_CROPS = [
  "broccoli",
  "pepper",
  "bell_pepper",
  "celery",
  "green_bean",
  "tomato",
  "eggplant",
] as const satisfies readonly StackAcresItem[];

/** What one of `item` sells for, whatever space it started in. */
export function machineItemSellPrice(item: MachineItemId): number {
  if (isStackAcresItem(item)) return stackAcresItemSellPrice(item);
  return MACHINE_ITEM_CATALOGUE[item].sellPrice;
}

/** The painter name for `item`, whatever space it started in -- the same
 *  delegation `machineItemLabel` takes for a StackAcresItem. */
export function machineItemIcon(item: MachineItemId): string {
  if (isStackAcresItem(item)) return STACKACRES_ITEM_CATALOGUE[item].icon;
  return MACHINE_ITEM_CATALOGUE[item].icon;
}

/** "3 Wheat", "1 Flour" -- delegates to items.ts's own `itemLabel` for
 *  whatever `item` is a StackAcresItem, so there is exactly one place either
 *  pluralisation rule is written. */
/** Just the noun, singular or plural for `quantity`: "Onion", "Carrots". */
export function machineItemNoun(item: MachineItemId, quantity: number): string {
  const def = isStackAcresItem(item) ? STACKACRES_ITEM_CATALOGUE[item] : MACHINE_ITEM_CATALOGUE[item];
  return quantity === 1 ? def.label : def.plural;
}

export function machineItemLabel(item: MachineItemId, quantity: number): string {
  if (isStackAcresItem(item)) return itemLabel(item, quantity);
  const def = MACHINE_ITEM_CATALOGUE[item];
  return `${quantity.toLocaleString()} ${quantity === 1 ? def.label : def.plural}`;
}

/** The name alone, for a heading that shows the amount some other way: "Lettuce", "Cabbages". */
export function machineItemPlural(item: MachineItemId): string {
  return isStackAcresItem(item) ? STACKACRES_ITEM_CATALOGUE[item].plural : MACHINE_ITEM_CATALOGUE[item].plural;
}

/** A short player-facing hint for the shelf. Exact requirements still live in
 * the recipe and contract panels. */
export function machineItemPurpose(item: MachineItemId): string {
  if (item === "wood" || item === "stone") return "Building material — keep some for farm upgrades.";
  if (item === "straw") return "Farm material — keep it for coop and animal bedding.";
  if (item === "bluegill") return "Fry it at the stew pot, fill a supply order, or give it as a gift.";
  if (item === "trout") return "Cook it into chowder, fill a supply order, or give it as a gift.";
  if (item === "catfish") return "Stew it at the stew pot, fill a supply order, or give it as a gift.";
  if (isFishSpecies(item)) return "Sell it at the general store, or give it as a gift.";
  if ((FRESH_SUPPLY_CROPS as readonly string[]).includes(item)) return "Fresh produce for grocery and shelter supply orders, or a gift.";
  if (item === "meat" || item === "prime_venison") return "From a clean harvest in the Deep Woods. Cook it, ship it or sell it.";
  if (item === "pelt") return "A clean pelt. Cure it at the kitchen counter, or sell it.";
  if (item === "hunting_tag") return "Lets you take one deer or boar. Spent on a clean harvest.";
  if (isMachineProcessedItem(item)) return "Use in recipes or town orders, or sell it in town.";
  return "Use in recipes, animal care, gifts, or town orders.";
}
