/**
 * The Resource Guide: for any item the player can hold, what it is, what
 * uses it and where to get more.
 *
 * Every use and every source is read off the catalogues that already run the
 * farm (recipes, machines, axe, contracts, gifts, quests), so the guide
 * cannot disagree with the game. Only the
 * one-line descriptions and the "is this source open" facts are written here.
 */

import { STACKACRES_LIVESTOCK, isLivestock, type StackAcresStock } from "./catalogue";
import { AXE_LEVELS, AXE_LEVEL_DEFS } from "./axe";
import { CONTRACT_RUNGS } from "./contracts";
import { FOOD_ENERGY, isFoodItem } from "./energy";
import { EMPIRE_BUILDINGS, EMPIRE_BUILDING_KINDS } from "./empire-buildings";
import { SHELF_FEED_ORDERS } from "./feeding";
import { FISHING_BAIT_ITEM, FISH_SPECIES } from "./fishing";
import { GIFTABLE_ITEMS, NPC_GIFT_CATALOGUE, FRIENDSHIP_NPCS } from "./friendship";
import { STACKACRES_YIELDS, STACKACRES_ITEMS } from "./items";
import { MACHINE_CATALOGUE, MACHINE_KINDS, isRetiredMachine, type MachineKind } from "./machines";
import {
  ALL_MACHINE_ITEM_IDS,
  MACHINE_ITEM_CATALOGUE,
  machineItemIcon,
  machineItemNoun,
  machineItemSellPrice,
  type MachineItemId,
} from "./machine-items";
import { TOWN_BUYERS, townBuyerFor } from "./town-buyers";
import { RECIPE_CATALOGUE, RECIPE_IDS, type RecipeId } from "./recipes";
import { SOIL_ENRICH_USE_LABEL, isSoilEnrichingItem } from "./soil-enrich";
import { TRAVELER_QUESTS, questFlatObjectives } from "./story/quests";
import { TRAVELER_IDS } from "./story/travelers";
import { isHerdStock } from "./herd";
import { HOME_SECTORS } from "./sectors";
import { stockZone } from "./world";

/** Anything the guide can describe: the shared inventory. */
export type GuideItemId = MachineItemId;

// ALL_MACHINE_ITEM_IDS lists wheat twice (it is both a crop and a machine input).
export const GUIDE_ITEM_IDS: readonly GuideItemId[] = [...new Set<GuideItemId>(ALL_MACHINE_ITEM_IDS)];

/** A screen the guide can send the player to. The farm maps each to its own opener. */
export type GuideDestinationId = "workshop" | "house" | "contracts";

export const GUIDE_DESTINATION_LABELS: Readonly<Record<GuideDestinationId, string>> = {
  workshop: "Open the Workshop",
  house: "Open the kitchen",
  contracts: "Open the Town Board",
};

export type ResourceUseKind =
  | "recipe"
  | "build"
  | "axe"
  | "empire"
  | "contract"
  | "vat"
  | "cellar"
  | "eat"
  | "quest"
  | "gift"
  | "feed"
  | "bait"
  | "soil"
  | "sell";

export interface ResourceUse {
  kind: ResourceUseKind;
  label: string;
  /** Short second line, e.g. how many it takes. */
  detail?: string;
  destination?: GuideDestinationId;
  /** The machine behind a recipe or build, for the unlock check. */
  machine?: MachineKind;
  /** The recipe behind a recipe use, for the unlock check. */
  recipe?: RecipeId;
}

export interface ResourceSource {
  label: string;
  /** False while the player has no way to do it on the live farm. */
  open: boolean;
  /** Why it is not open, in a sentence the guide can show. */
  note?: string;
  destination?: GuideDestinationId;
  /** The recipe behind a crafted source. */
  recipe?: RecipeId;
}

export interface ResourceGuideEntry {
  item: GuideItemId;
  label: string;
  plural: string;
  icon: string;
  description: string;
  /** Gold one sells for. */
  sellPrice: number;
  uses: ResourceUse[];
  sources: ResourceSource[];
}

/* ------------------------------------------------------------------ */
/* Descriptions                                                        */
/* ------------------------------------------------------------------ */

const DESCRIPTIONS: Readonly<Record<GuideItemId, string>> = {
  eggs: "Laid by your hens.",
  wool: "Fleece from your sheep.",
  milk: "Fresh milk from your cattle.",
  lettuce: "A fast-growing leafy green.",
  spinach: "A fast-growing leafy green.",
  radish: "A fast-growing root.",
  onion: "A fast-growing root.",
  carrot: "A fast-growing root.",
  potato: "A fast-growing root.",
  cabbage: "A fast-growing head of cabbage.",
  broccoli: "A mid-tier crop that takes a while to grow.",
  pepper: "A hot pepper. Not the same crop as the bell pepper.",
  bell_pepper: "A sweet bell pepper.",
  celery: "A crunchy mid-tier crop.",
  green_bean: "A mid-tier bean crop.",
  tomato: "A mid-tier tomato crop.",
  corn: "A slow, valuable crop.",
  eggplant: "A slow, valuable crop.",
  wheat: "The farm's grain crop.",
  straw: "A dry farm material for coop and animal bedding.",
  bluegill: "The common catch from the Homestead lake.",
  trout: "A fair catch from the Homestead lake.",
  catfish: "The rare catch from the Homestead lake.",
  meat: "Game meat from a clean harvest in the Deep Woods or the Far Field.",
  prime_venison: "The best cut, from a shot in the heart of the green.",
  pelt: "A clean pelt from a deer or boar.",
  hunting_tag: "A licence for one deer or boar. Bought at the Supply Store.",
  wood: "Chopped from the trees on the Homestead.",
  stone: "Broken out of boulders.",
  flour: "Ground from wheat at the Feed Grinder.",
  cheese: "Made from milk at the Cream Separator.",
  cloth: "Woven from wool at the Loom.",
  cake: "Baked from eggs, milk and flour in the kitchen oven.",
  bread: "Baked from flour in the kitchen oven.",
  stew: "Cooked from garden crops in the kitchen.",
  salad: "Tossed from greens at the kitchen counter.",
  cattle_feed: "Milled from corn for the cattle.",
  biscuits: "Baked from flour and an egg in the kitchen oven.",
  pot_pie: "Baked from flour and garden crops in the kitchen oven.",
  coleslaw: "Chopped from cabbage and carrot at the kitchen counter.",
  wool_blanket: "Woven from cloth at the Loom.",
  meat_pie: "Baked from flour, game meat and garden crops in the kitchen oven.",
  venison_stew: "Cooked from prime venison, game meat and garden crops.",
  cured_pelt: "A clean pelt, cured at the kitchen counter.",
  fish_fry: "Bluegill fried at the stew pot.",
  fish_chowder: "Trout chowder from the stew pot.",
  catfish_stew: "Catfish stewed with garden crops.",
};

/* ------------------------------------------------------------------ */
/* Sources                                                             */
/* ------------------------------------------------------------------ */

/**
 * Raw gathering that has no catalogue to read from. `open` is checked
 * against the map files by resource-guide.test.ts, so it cannot go stale:
 * the day a boulder or a thicket lands on a map the test fails until the
 * flag is flipped.
 */
export const GATHER_SOURCES: Readonly<Record<"fishing" | "hunting" | "wood" | "stone", ResourceSource>> = {
  fishing: { label: "Fish off the dock at the Homestead lake", open: true },
  hunting: { label: "Hunt in the Deep Woods or choose Hunt in the Far Field", open: true },
  wood: { label: "Chop the trees on the Homestead or in the Far Field", open: true },
  stone: { label: "Break the boulders in the wild land round the yard", open: true },
};

function isMachineBuildable(kind: MachineKind): boolean {
  return MACHINE_KINDS.includes(kind) && !isRetiredMachine(kind);
}

function stockIsOpen(stock: StackAcresStock): boolean {
  if (!isLivestock(stock) || isHerdStock(stock)) return true;
  return (HOME_SECTORS as readonly string[]).includes(stockZone(stock));
}

const STOCK_LABELS: Readonly<Record<string, string>> = { hen: "hens", pig: "sheep", cattle: "cattle" };

const MACHINE_DESTINATION: Readonly<Record<MachineKind, GuideDestinationId>> = {
  mill: "workshop",
  dairy: "workshop",
  loom: "workshop",
  vat: "workshop",
  smelter: "workshop",
  feed_silo: "workshop",
  barn: "workshop",
  oven: "house",
  stew_pot: "house",
  counter: "house",
  cellar: "house",
  farm_kitchen: "house",
};

/** Whether the player has any way to get `item` right now, following recipes back to their raw inputs. */
export function isObtainable(item: GuideItemId, seen: ReadonlySet<string> = new Set()): boolean {
  if (seen.has(item)) return false;
  const next = new Set(seen).add(item);
  return resourceSources(item).some((source) => {
    if (!source.open) return false;
    if (!source.recipe) return true;
    const recipe = RECIPE_CATALOGUE[source.recipe];
    return isMachineBuildable(recipe.machine) && recipe.inputs.every((input) => isObtainable(input.item, next));
  });
}

export function resourceSources(item: GuideItemId): ResourceSource[] {
  const sources: ResourceSource[] = [];

  for (const [stock, produce] of Object.entries(STACKACRES_YIELDS)) {
    if (produce.item !== item) continue;
    const open = stockIsOpen(stock as StackAcresStock);
    const livestock = (STACKACRES_LIVESTOCK as readonly string[]).includes(stock);
    sources.push({
      label: livestock ? `Keep ${STOCK_LABELS[stock] ?? stock}` : `Grow it in a bed`,
      open,
      note: open ? undefined : "The pen for this animal is not open yet.",
    });
  }

  for (const id of RECIPE_IDS) {
    const recipe = RECIPE_CATALOGUE[id];
    if (recipe.output.item !== item) continue;
    sources.push({
      label: `${recipe.label} at the ${MACHINE_CATALOGUE[recipe.machine].label}`,
      open: true,
      destination: MACHINE_DESTINATION[recipe.machine],
      recipe: id,
    });
  }

  if ((FISH_SPECIES as readonly string[]).includes(item)) sources.push(GATHER_SOURCES.fishing);
  if (item === "meat" || item === "prime_venison" || item === "pelt") sources.push(GATHER_SOURCES.hunting);
  if (item === "hunting_tag") sources.push({ label: "Buy at the Supply Store, up to three a game week", open: true });
  if (item === "wood") sources.push(GATHER_SOURCES.wood);
  if (item === "stone") sources.push(GATHER_SOURCES.stone);
  if (item === "straw") sources.push({ label: "Harvest Wheat", open: true });

  return sources;
}

/* ------------------------------------------------------------------ */
/* Uses                                                                */
/* ------------------------------------------------------------------ */

export function resourceUses(item: GuideItemId): ResourceUse[] {
  const uses: ResourceUse[] = [];

  if (item === "straw") {
    uses.push(
      { kind: "build", label: "Build a Hen Coop", detail: "Takes 12 Straw" },
      { kind: "feed", label: "Sheep and cattle bedding", detail: "Takes 1 per feeding cycle" },
    );
  }

  for (const id of RECIPE_IDS) {
    const recipe = RECIPE_CATALOGUE[id];
    const input = recipe.inputs.find((entry) => entry.item === item);
    if (!input) continue;
    uses.push({
      kind: "recipe",
      label: `${recipe.label} at the ${MACHINE_CATALOGUE[recipe.machine].label}`,
      detail: `Takes ${input.quantity}`,
      destination: MACHINE_DESTINATION[recipe.machine],
      machine: recipe.machine,
      recipe: id,
    });
  }

  for (const kind of MACHINE_KINDS) {
    if (isRetiredMachine(kind)) continue;
    const cost = MACHINE_CATALOGUE[kind].materials?.find((entry) => entry.item === item);
    if (!cost) continue;
    uses.push({
      kind: "build",
      label: `Build the ${MACHINE_CATALOGUE[kind].label}`,
      detail: `Takes ${cost.quantity}`,
      destination: MACHINE_DESTINATION[kind],
      machine: kind,
    });
  }

  for (const level of AXE_LEVELS) {
    const cost = AXE_LEVEL_DEFS[level].materials?.find((entry) => entry.item === item);
    if (!cost) continue;
    uses.push({ kind: "axe", label: `Make the ${AXE_LEVEL_DEFS[level].label}`, detail: `Takes ${cost.quantity}`, destination: "workshop" });
  }

  for (const kind of EMPIRE_BUILDING_KINDS) {
    const cost = EMPIRE_BUILDINGS[kind].materials.find((entry) => entry.item === item);
    if (!cost) continue;
    uses.push({ kind: "empire", label: `Raise the ${EMPIRE_BUILDINGS[kind].label} in the Far Field`, detail: `Takes ${cost.quantity}` });
  }

  const rungs = CONTRACT_RUNGS.filter((rung) => rung.item === item);
  if (rungs.length > 0) {
    uses.push({ kind: "contract", label: "Town orders", detail: "The town posts orders for it", destination: "contracts" });
  }

  if (isFoodItem(item)) {
    uses.push({ kind: "eat", label: `Eat it for ${FOOD_ENERGY[item]} energy`, destination: "house" });
  }

  for (const id of TRAVELER_IDS) {
    for (const quest of TRAVELER_QUESTS[id]) {
      if (questFlatObjectives(quest).some((objective) => objective.kind === "deliver" && objective.item === item)) {
        uses.push({ kind: "quest", label: `Quest: ${quest.title}` });
      }
    }
  }

  if ((GIFTABLE_ITEMS as readonly string[]).includes(item)) {
    const fans = FRIENDSHIP_NPCS.filter((npc) => NPC_GIFT_CATALOGUE[npc].preferences[item as MachineItemId]);
    uses.push({
      kind: "gift",
      label:
        fans.length > 0
          ? `Gift it: ${fans.map((npc) => NPC_GIFT_CATALOGUE[npc].label).join(", ")} like it`
          : "Gift it to a neighbour",
      detail: "Builds friendship",
    });
  }

  for (const { order, noun } of Object.values(SHELF_FEED_ORDERS)) {
    if ((order as readonly string[]).includes(item)) uses.push({ kind: "feed", label: `${noun} feed` });
  }
  if (item === FISHING_BAIT_ITEM) uses.push({ kind: "bait", label: "Fishing bait" });
  if (isSoilEnrichingItem(item)) uses.push({ kind: "soil", label: SOIL_ENRICH_USE_LABEL });

  const sellable = (STACKACRES_ITEMS as readonly string[]).includes(item) || item in MACHINE_ITEM_CATALOGUE;
  // Nobody in town buys what the farm builds with (./town-buyers.ts), so that has no sell row.
  const buyerId = sellable ? townBuyerFor(item as MachineItemId) : null;
  if (buyerId !== null) {
    const price = machineItemSellPrice(item as MachineItemId);
    if (price <= 0) return uses;
    const buyer = TOWN_BUYERS[buyerId];
    uses.push({
      kind: "sell",
      label: `Sell for ${price.toLocaleString()} Gold each`,
      detail: `${buyer.name} buys it at ${buyer.place} in town.`,
    });
  }

  return uses;
}

/* ------------------------------------------------------------------ */
/* Entry                                                               */
/* ------------------------------------------------------------------ */

export function resourceGuideEntry(item: GuideItemId): ResourceGuideEntry {
  return {
    item,
    label: machineItemNoun(item, 1),
    plural: machineItemNoun(item, 2),
    icon: machineItemIcon(item),
    description: DESCRIPTIONS[item],
    sellPrice: machineItemSellPrice(item),
    uses: resourceUses(item),
    sources: resourceSources(item),
  };
}

