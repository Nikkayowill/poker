/** The Resource Guide: for any item the player can hold, what it is, what uses it and where to get more. */

import { STACKACRES_LIVESTOCK, isLivestock, isStackAcresCrop, stackacresCapacityMaterials, type StackAcresStock } from "./catalogue";
import { AXE_LEVELS, AXE_LEVEL_DEFS } from "./axe";
import { CONTRACT_RUNGS } from "./contracts";
import { FOOD_ENERGY, isFoodItem } from "./energy";
import { EMPIRE_BUILDINGS, EMPIRE_BUILDING_KINDS } from "./empire-buildings";
import { SHELF_FEED_ORDERS } from "./feeding";
import { FISH, FISHING_BAIT_ITEM, isFishSpecies, FISH_SPECIES, type FishSpecies } from "./fishing";
import { GIFTABLE_ITEMS, NPC_GIFT_CATALOGUE, FRIENDSHIP_NPCS } from "./friendship";
import { STACKACRES_YIELDS, STACKACRES_ITEMS } from "./items";
import { LUNCH_ENERGY, SNACK_INGREDIENTS, SNACK_LABEL } from "./lunch";
import { BAKERY_BREAD_PRICE, MARKET_BOOTH_WOOD } from "./town-trade";
import { MACHINE_CATALOGUE, MACHINE_KINDS, type MachineKind } from "./machines";
import {
  ALL_MACHINE_ITEM_IDS,
  MACHINE_ITEM_CATALOGUE,
  machineItemIcon,
  machineItemNoun,
  machineItemSellPrice,
  type MachineItemId,
} from "./machine-items";
import { MARKET_BOOTH_LOCATION, TOWN_BUYERS, townBuyerFor } from "./town-buyers";
import { RECIPE_CATALOGUE, RECIPE_IDS, type RecipeId } from "./recipes";
import { SOIL_ENRICH_USE_LABEL, isSoilEnrichingItem } from "./soil-enrich";
import { isHerdStock } from "./herd";
import { BAKED_DISHES, dishInputs, isIngredient } from "./restaurant-menu";
import { HOME_SECTORS } from "./sectors";
import { stockZone } from "./world";
import { PATH_STONE_COST } from "./cobblestone";
import { FENCE_WOOD_COST } from "./fences";
import { GREENHOUSE_BUILD_COST } from "./greenhouse";
import { GROCERY_ECONOMY, groceryStockBin } from "./grocery-economy";
import { INSTITUTION_IDS, INSTITUTION_LABELS } from "./institutions";
import { isLoungeMeal, loungeMealPrice } from "./lounge";
import { REVIVAL_STAGES } from "./revival";
import { SPRINKLER_DEFS, SPRINKLER_KINDS } from "./sprinklers";

export type GuideItemId = MachineItemId;

export const GUIDE_ITEM_IDS: readonly GuideItemId[] = [...new Set<GuideItemId>(ALL_MACHINE_ITEM_IDS)];

type ResourceUseKind =
  | "recipe"
  | "build"
  | "repair"
  | "business"
  | "axe"
  | "empire"
  | "contract"
  | "eat"
  | "gift"
  | "feed"
  | "bait"
  | "soil"
  | "business"
  | "sell";

interface ResourceUse {
  kind: ResourceUseKind;
  label: string;
  detail?: string;
  machine?: MachineKind;
  recipe?: RecipeId;
}

interface ResourceSource {
  label: string;
  open: boolean;
  note?: string;
  recipe?: RecipeId;
}

export interface ResourceGuideEntry {
  item: GuideItemId;
  label: string;
  plural: string;
  icon: string;
  description: string;
  sellPrice: number;
  uses: ResourceUse[];
  sources: ResourceSource[];
}

/* ------------------------------------------------------------------ */
/* Descriptions                                                        */
/* ------------------------------------------------------------------ */

const FISH_NOTES = Object.fromEntries(FISH_SPECIES.map((species) => [species, FISH[species].note])) as Record<FishSpecies, string>;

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
  wheat: `Grind ${RECIPE_CATALOGUE.flour.inputs[0].quantity} Wheat into Flour at the Feed Grinder, then bake Bread in the Oven.`,
  straw: "Harvest Wheat for coop construction and animal bedding.",
  ...FISH_NOTES,
  meat: "Game meat from a clean harvest in the Deep Woods or the Far Field.",
  prime_venison: "The best cut, from a heart shot on big game with Easy aim off.",
  pelt: "A clean pelt from big game, a fox or a coyote.",
  hunting_tag: "A licence for one head of big game. The General Store sells it.",
  wood: "Chopped from the trees on the Homestead.",
  stone: "Broken out of boulders.",
  flour: `Cora sells wheat seed in Town Square. Grind ${RECIPE_CATALOGUE.flour.inputs[0].quantity} Wheat at the Feed Grinder in the Workshop. Take ${RECIPE_CATALOGUE.bread.inputs[0].quantity} Flour to the Oven in the House to bake Bread.`,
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
export const GATHER_SOURCES: Readonly<Record<"fishing" | "harbour" | "hunting" | "wood" | "stone", ResourceSource>> = {
  fishing: { label: "Fish from shore at the Homestead lake or creek, or in the Far Field", open: true },
  harbour: { label: "Fish from shore along the City river or harbour", open: true },
  hunting: { label: "Hunt in the Deep Woods or choose Hunt in the Far Field", open: true },
  wood: { label: "Chop the trees on the Homestead or in the Far Field", open: true },
  stone: { label: "Break the boulders in the yard, which come back, or in the wild land round it", open: true },
};

function isMachineBuildable(kind: MachineKind): boolean {
  return MACHINE_KINDS.includes(kind);
}

function stockIsOpen(stock: StackAcresStock): boolean {
  if (!isLivestock(stock) || isHerdStock(stock)) return true;
  return (HOME_SECTORS as readonly string[]).includes(stockZone(stock));
}

const STOCK_LABELS: Readonly<Record<string, string>> = { hen: "hens", pig: "sheep", cattle: "cattle" };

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
      label: livestock ? `Keep ${STOCK_LABELS[stock] ?? stock}, sold at the Sale Barn` : `Grow it in a bed`,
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
      recipe: id,
    });
  }

  if (item === "bread") sources.push({ label: `Buy at the Bakery for ${BAKERY_BREAD_PRICE} Gold per loaf`, open: true });
  if (isFishSpecies(item)) sources.push(FISH[item].water === "lake" ? GATHER_SOURCES.fishing : GATHER_SOURCES.harbour);
  if (item === "meat" || item === "prime_venison" || item === "pelt") sources.push(GATHER_SOURCES.hunting);
  if (item === "hunting_tag") sources.push({ label: "Buy at the General Store, up to three a game week", open: true });
  if (item === "wood") sources.push(GATHER_SOURCES.wood);
  if (item === "stone") sources.push(GATHER_SOURCES.stone);
  if (item === "straw") sources.push({ label: "Harvest Wheat", open: true });

  return sources;
}

/** One short line on where a good comes from, for a town order the farm is short on. Null when nothing open gives it. */
export function whereToGet(item: GuideItemId): string | null {
  const source = resourceSources(item).find((each) => each.open);
  if (!source) return null;
  if (source.recipe) return `Make it at the ${MACHINE_CATALOGUE[RECIPE_CATALOGUE[source.recipe].machine].label}.`;
  return `${source.label}.`;
}

/** The businesses that take this good straight from the farm. */
export function businessesTaking(item: GuideItemId): string[] {
  const names: string[] = [];
  if (isIngredient(item)) names.push(BAKED_DISHES.some((dish) => dishInputs(dish).some((input) => input.item === item)) ? "Restaurant and bakery fridges" : "Restaurant fridge");
  if (groceryStockBin(item)) names.push("Market");
  if (isLoungeMeal(item)) names.push("Lounge kitchen");
  return names;
}

const FARM_MATERIAL: Partial<Record<GuideItemId, string>> = {
  wood: "Building material. Keep some for farm upgrades.",
  stone: "Building material. Keep some for farm upgrades.",
  straw: "Farm material. Keep it for coop and animal bedding.",
  hunting_tag: "Lets you take one head of big game: deer, boar, elk or bear.",
};

/** One line on what a held good is for, read from the rules, so it never promises a use the game does not have. */
export function itemPurposeLine(item: GuideItemId): string {
  if (FARM_MATERIAL[item]) return FARM_MATERIAL[item];
  const uses = resourceUses(item);
  const made = uses.flatMap((use) => (use.recipe ? [RECIPE_CATALOGUE[use.recipe].label] : []));
  const has = (kind: ResourceUseKind) => uses.some((use) => use.kind === kind);
  const parts: string[] = [];
  if (made.length > 0) parts.push(`Goes into ${made.slice(0, 3).join(", ")}${made.length > 3 ? ` and ${made.length - 3} more` : ""}.`);
  if (isFishSpecies(item)) parts.push(`Grill it at a campfire or stove for ${LUNCH_ENERGY.grilled_fish} energy.`);
  if (isFoodItem(item)) parts.push(`Eat it for ${FOOD_ENERGY[item]} energy.`);
  if (has("feed")) parts.push("Feeds your animals.");
  if (has("contract")) parts.push("Town orders ask for it.");
  if (parts.length === 0) parts.push(has("gift") ? "Sell it or give it as a gift." : "Made to sell.");
  return parts.join(" ");
}

export function resourceUses(item: GuideItemId): ResourceUse[] {
  const uses: ResourceUse[] = [];

  if (item === "wood") {
    uses.push({ kind: "build", label: "Build your booth at the Farmers’ Market", detail: `Get a free license at the Post Office, then bring ${MARKET_BOOTH_WOOD} Wood.` });
  }

  if (item === "straw") {
    uses.push(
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
      machine: recipe.machine,
      recipe: id,
    });
  }

  for (const kind of MACHINE_KINDS) {
    const cost = MACHINE_CATALOGUE[kind].materials?.find((entry) => entry.item === item);
    if (!cost) continue;
    uses.push({
      kind: "build",
      label: `Build the ${MACHINE_CATALOGUE[kind].label}`,
      detail: `Takes ${cost.quantity}`,
      machine: kind,
    });
  }

  for (const level of AXE_LEVELS) {
    const cost = AXE_LEVEL_DEFS[level].materials?.find((entry) => entry.item === item);
    if (!cost) continue;
    uses.push({ kind: "axe", label: `Make the ${AXE_LEVEL_DEFS[level].label}`, detail: `Takes ${cost.quantity}` });
  }

  for (const kind of EMPIRE_BUILDING_KINDS) {
    const cost = EMPIRE_BUILDINGS[kind].materials.find((entry) => entry.item === item);
    if (!cost || EMPIRE_BUILDINGS[kind].soldIn.length === 0) continue;
    uses.push({ kind: "empire", label: `Build a ${EMPIRE_BUILDINGS[kind].label}`, detail: `Takes ${cost.quantity}` });
  }

  const glass = Object.entries(GREENHOUSE_BUILD_COST).find(([material]) => material === item)?.[1];
  if (glass) uses.push({ kind: "build", label: "Build the Greenhouse", detail: `Takes ${glass}` });
  for (const kind of SPRINKLER_KINDS) {
    const def = SPRINKLER_DEFS[kind];
    const each = item === "wood" ? def.wood : item === "stone" ? def.stone : 0;
    if (each > 0) uses.push({ kind: "build", label: `Make a ${def.label}`, detail: `Takes ${each}` });
  }
  if (item === "wood") uses.push({ kind: "build", label: "Put up fence from your Bag", detail: `Takes ${FENCE_WOOD_COST} a piece` });
  if (item === "stone") uses.push({ kind: "build", label: "Lay cobblestone from your Bag", detail: `Takes ${PATH_STONE_COST} a piece` });
  const room = STACKACRES_LIVESTOCK.flatMap((stock) => stackacresCapacityMaterials(stock).filter((cost) => cost.item === item).map((cost) => cost.quantity));
  if (room.length > 0) uses.push({ kind: "build", label: "Make room for another animal", detail: `Takes ${Math.min(...room)} to ${Math.max(...room)}` });

  const repairs = INSTITUTION_IDS.flatMap((id) => {
    const amounts = REVIVAL_STAGES[id].flatMap(({ cost }) => cost.materials.filter((each) => each.item === item).map((each) => each.quantity));
    return amounts.length > 0 ? [{ id, total: amounts.reduce((sum, each) => sum + each, 0) }] : [];
  });
  if (repairs.length > 0) {
    uses.push({
      kind: "repair",
      label: `Repair ${repairs.length === INSTITUTION_IDS.length ? "the town" : `the ${repairs.map(({ id }) => INSTITUTION_LABELS[id]).join(" and ")}`}`,
      detail: `Takes ${repairs.reduce((sum, { total }) => sum + total, 0).toLocaleString()} in all`,
    });
  }

  const rungs = CONTRACT_RUNGS.filter((rung) => rung.item === item);
  if (rungs.length > 0) {
    uses.push({ kind: "contract", label: "Town orders", detail: "Deliver it when requested on the Supply Board at the sign on Country Road or Post Office counter." });
  }

  if (isFoodItem(item)) {
    uses.push({ kind: "eat", label: `Eat it for ${FOOD_ENERGY[item]} energy`, detail: "Eat at home or pack it in your Lunch Bag to eat anywhere." });
  }

  const cooking = "Use the house stove or set up a free campfire from your Bag on the Homestead.";
  if (isFishSpecies(item)) {
    uses.push({ kind: "eat", label: `Grill one fish for ${LUNCH_ENERGY.grilled_fish} energy`, detail: cooking });
  }
  if (item === "meat" || item === "bread") {
    const snack = item === "meat" ? "seared_meat" : "bread_bites";
    for (const dish of [snack, "meat_sandwich"] as const) {
      uses.push({
        kind: "eat",
        label: `${SNACK_LABEL[dish]} · ${LUNCH_ENERGY[dish]} energy`,
        detail: `Takes ${SNACK_INGREDIENTS[dish]}. ${cooking}`,
      });
    }
  }

  if ((GIFTABLE_ITEMS as readonly string[]).includes(item)) {
    const fans = FRIENDSHIP_NPCS.filter((npc) => NPC_GIFT_CATALOGUE[npc].preferences[item as MachineItemId]);
    uses.push({
      kind: "gift",
      label:
        fans.length > 0
          ? `Gift it: ${fans.map((npc) => NPC_GIFT_CATALOGUE[npc].label).join(", ")} ${fans.length === 1 ? "likes" : "like"} it`
          : "Gift it to a neighbour",
      detail: "Builds friendship",
    });
  }

  for (const { order, noun } of Object.values(SHELF_FEED_ORDERS)) {
    if ((order as readonly string[]).includes(item)) uses.push({ kind: "feed", label: `${noun} feed` });
  }
  const businesses = businessesTaking(item);
  if (businesses.length > 0) {
    uses.push({ kind: "business", label: `Stock a business you own: ${businesses.join(", ")}`, detail: "Goods moved there stay there." });
  }
  if (item === FISHING_BAIT_ITEM) uses.push({ kind: "bait", label: "Fishing bait" });
  if (isSoilEnrichingItem(item)) uses.push({ kind: "soil", label: SOIL_ENRICH_USE_LABEL });

  if (item === "stone") {
    uses.push({ kind: "business", label: `Load it on the town truck for ${machineItemSellPrice(item)} Gold each`, detail: "It comes once you own the Market, and asks for different goods each time." });
  }
  if (isIngredient(item)) uses.push({ kind: "business", label: "Stock your own Restaurant or Bakery" });
  if (isLoungeMeal(item)) uses.push({ kind: "business", label: `Serve it in your own Lounge for ${loungeMealPrice(item).toLocaleString()} Gold` });
  if (groceryStockBin(item) !== null) {
    uses.push({ kind: "business", label: "Sell it in your own Market", detail: `Shoppers pay ${GROCERY_ECONOMY.retailMultiplier} times its usual price` });
  }

  const sellable = (STACKACRES_ITEMS as readonly string[]).includes(item) || item in MACHINE_ITEM_CATALOGUE;
  const buyerId = sellable ? townBuyerFor(item as MachineItemId) : null;
  if (buyerId !== null) {
    const price = machineItemSellPrice(item as MachineItemId);
    if (price <= 0) return uses;
    const buyer = TOWN_BUYERS[buyerId];
    uses.push({
      kind: "sell",
      // Crop prices of 10 or more move with the town's supply (regional-supply.ts `marketQuote`).
      label: `Sell for ${isStackAcresCrop(item) && price >= 10 ? "about " : ""}${price.toLocaleString()} Gold each`,
      detail: buyerId === "market-booth"
        ? `Take the west road from the farm. Get licensed at the Post Office and build your booth ${MARKET_BOOTH_LOCATION}.`
        : `${buyer.name} buys it at ${buyer.place} in town.`,
    });
  }

  return uses;
}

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

