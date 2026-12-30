/** Which recipes and other farm uses want an item, and what a recipe is still missing. */

import { isStackAcresCrop } from "./catalogue";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { machineItemSellPrice, type MachineItemId } from "./machine-items";
import { RECIPE_CATALOGUE, RECIPE_IDS, recipeRawGoldValue, type RecipeId } from "./recipes";
import {
  SHELF_FEED_ORDERS,
  isHenFeedItem,
  servingBonusEggs,
  servingBonusWeight,
  type ServingSource,
} from "./feeding";
import { FISHING_BAIT_ITEM, isFishSpecies } from "./fishing";
import { MACHINE_CATALOGUE } from "./machines";
import { SOIL_ENRICH_USE_LABEL, isSoilEnrichingItem } from "./soil-enrich";

export function recipesUsing(item: MachineItemId): RecipeId[] {
  return RECIPE_IDS.filter((id) => RECIPE_CATALOGUE[id].inputs.some((input) => input.item === item));
}

function feedNounFor(item: MachineItemId): string | null {
  for (const { order, noun } of Object.values(SHELF_FEED_ORDERS)) {
    if ((order as readonly string[]).includes(item)) return noun;
  }
  return null;
}

function recipeUseLabel(recipe: RecipeId): string {
  const def = RECIPE_CATALOGUE[recipe];
  const noun = feedNounFor(def.output.item);
  return noun ? `${noun} feed (at the ${MACHINE_CATALOGUE[def.machine].label})` : def.label;
}

export function otherUsesOf(item: MachineItemId): string[] {
  const uses: string[] = [];
  const noun = feedNounFor(item);
  if (noun && noun !== "Hog" && noun !== "Steer") {
    const eggs = isHenFeedItem(item) ? servingBonusEggs(item) : 0;
    uses.push(eggs > 0 ? `${noun} feed (+${eggs} egg${eggs === 1 ? "" : "s"})` : `${noun} feed`);
  }
  const fattens = (["hog", "steer"] as const).filter((stock) => servingBonusWeight(stock, item as ServingSource) > 0);
  if (fattens.length > 0) uses.push(`Fattens ${fattens.map((stock) => `${stock}s`).join(" and ")}`);
  if (item === FISHING_BAIT_ITEM) uses.push("Fishing bait");
  if (isSoilEnrichingItem(item)) uses.push(SOIL_ENRICH_USE_LABEL);
  return uses;
}

export function wantedForLine(item: MachineItemId): string | null {
  const labels = [...recipesUsing(item).map(recipeUseLabel), ...otherUsesOf(item)];
  return labels.length > 0 ? `For: ${labels.join(", ")}` : null;
}

interface RecipeIngredient {
  item: MachineItemId;
  need: number;
  have: number;
  missing: number;
}

export function recipeIngredients(recipe: RecipeId, inventory: StackAcresInventory): RecipeIngredient[] {
  return RECIPE_CATALOGUE[recipe].inputs.map((input) => {
    const have = inventoryQuantity(inventory, input.item);
    return { item: input.item, need: input.quantity, have, missing: Math.max(0, input.quantity - have) };
  });
}

const WHERE: Partial<Record<MachineItemId, string>> = {
  flour: "Grind Wheat in the Workshop",
  eggs: "From your hens",
  milk: "From your cows",
  meat: "Hunt for it",
  prime_venison: "Prime cut of big game",
  pelt: "Hunt for it",
  wool: "From your sheep",
  cloth: "Weave wool at the Loom",
};

/** Where to get what a recipe is short of, in a few words. The count beside it says how many. */
export function whereToGet(ingredient: RecipeIngredient): string | null {
  if (ingredient.missing === 0) return null;
  return WHERE[ingredient.item] ?? (isFishSpecies(ingredient.item) ? "Fish for it" : isStackAcresCrop(ingredient.item) ? "Grow it in a bed" : null);
}

/** The same dishes, with the ones every ingredient is on hand for moved to the front. */
export function cookableFirst(recipes: readonly RecipeId[], inventory: StackAcresInventory): RecipeId[] {
  const ready = (recipe: RecipeId) => recipeIngredients(recipe, inventory).every((ingredient) => ingredient.missing === 0);
  return [...recipes].sort((a, b) => Number(ready(b)) - Number(ready(a)));
}

/** From this price up, what the town pays for a crop moves with its supply (./regional-supply.ts `marketQuote`). */
const MOVING_PRICE = 10;

/** What one batch sells for beside what goes into it, so nobody has to add it up to know whether making it pays. */
export function recipeWorthLine(recipe: RecipeId): string {
  const { inputs, output } = RECIPE_CATALOGUE[recipe];
  const made = output.quantity * machineItemSellPrice(output.item);
  const raw = recipeRawGoldValue(recipe) * output.quantity;
  const moves = inputs.some(({ item }) => isStackAcresCrop(item) && machineItemSellPrice(item) >= MOVING_PRICE);
  return `Sells for ${made.toLocaleString("en-US")} Gold. What goes in sells for ${moves ? "about " : ""}${raw.toLocaleString("en-US")}.`;
}
