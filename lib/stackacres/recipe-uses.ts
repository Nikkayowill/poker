/** Which recipes and other farm uses want an item, and what a recipe is still missing. */

import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { machineItemNoun, type MachineItemId } from "./machine-items";
import { RECIPE_CATALOGUE, RECIPE_IDS, type RecipeId } from "./recipes";
import {
  SHELF_FEED_ORDERS,
  isHenFeedItem,
  servingBonusEggs,
  servingBonusWeight,
  type ServingSource,
} from "./feeding";
import { FISHING_BAIT_ITEM } from "./fishing";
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

export function missingLine(ingredient: RecipeIngredient): string | null {
  if (ingredient.missing === 0) return null;
  const need = `Need ${ingredient.missing} more ${machineItemNoun(ingredient.item, ingredient.missing)}`;
  // Flour is the one ingredient that is neither grown, caught nor cooked, so say where it comes from.
  return ingredient.item === "flour" ? `${need}. Grind Wheat in the Workshop` : need;
}

/** The same dishes, with the ones every ingredient is on hand for moved to the front. */
export function cookableFirst(recipes: readonly RecipeId[], inventory: StackAcresInventory): RecipeId[] {
  const ready = (recipe: RecipeId) => recipeIngredients(recipe, inventory).every((ingredient) => ingredient.missing === 0);
  return [...recipes].sort((a, b) => Number(ready(b)) - Number(ready(a)));
}
