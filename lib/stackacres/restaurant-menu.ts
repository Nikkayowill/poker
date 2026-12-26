/**
 * What the restaurant cooks, what it charges, and what sits in its fridge.
 *
 * A dish is one of the farm kitchen's own recipes (./recipes.ts), so nothing new has to be grown for it. It
 * sells for a little more than the finished meal fetches in town. The Market delivers the everyday
 * ingredients at a markup high enough that cooking only bought food does not turn Gold into more Gold on its
 * own: the profit is in what the farm grows. Fish and game are never delivered; they have to be caught.
 */

import { STACKACRES_CROPS } from "./catalogue";
import { machineItemSellPrice, type MachineItemId } from "./machine-items";
import { RECIPE_CATALOGUE, type RecipeInput } from "./recipes";

export const DISH_IDS = [
  "salad", "coleslaw", "stew", "bread", "pot_pie", "meat_pie", "venison_stew", "fish_fry", "fish_chowder", "catfish_stew", "biscuits", "cake",
] as const;
export type DishId = (typeof DISH_IDS)[number];

export type Venue = "restaurant" | "bakery";
export const BAKED_DISHES: readonly DishId[] = ["bread", "biscuits", "cake", "pot_pie", "meat_pie"];

export function platePicture(dish: DishId) {
  if (dish === "biscuits") return "plate-bread";
  if (dish === "cake") return "plate-pot_pie";
  return `plate-${dish}`;
}

export function isDish(value: string): value is DishId {
  return (DISH_IDS as readonly string[]).includes(value);
}

export const MENU_RULES = {
  /** A plate sells for this much more than the meal does in town. */
  markup: 1.25,
  /** What the Market charges to deliver, against what the ingredient sells for. */
  deliveryMarkup: 1.5,
  /** Dishes on one menu at most. */
  dishesPerMenu: 4,
  /** Ingredients the fridge holds. */
  fridgeHolds: 300,
} as const;

export function dishLabel(dish: DishId): string {
  return RECIPE_CATALOGUE[dish].label;
}

export function dishPrice(dish: DishId): number {
  return Math.ceil(machineItemSellPrice(dish) * RECIPE_CATALOGUE[dish].output.quantity * MENU_RULES.markup);
}

export function dishInputs(dish: DishId): readonly RecipeInput[] {
  return RECIPE_CATALOGUE[dish].inputs;
}

/** Everything any dish needs, once each. */
export const INGREDIENTS: readonly MachineItemId[] = [...new Set(DISH_IDS.flatMap((dish) => dishInputs(dish).map((input) => input.item)))];

export function isIngredient(value: string): value is MachineItemId {
  return (INGREDIENTS as readonly string[]).includes(value);
}

const DELIVERED = new Set<MachineItemId>([...STACKACRES_CROPS, "eggs", "milk", "flour"]);

/** What the Market charges to deliver one, or null for something it doesn't carry. */
export function deliveryPrice(item: MachineItemId): number | null {
  return isIngredient(item) && DELIVERED.has(item) ? Math.ceil(machineItemSellPrice(item) * MENU_RULES.deliveryMarkup) : null;
}

export type Fridge = Partial<Record<MachineItemId, number>>;

export function fridgeTotal(fridge: Fridge): number {
  return Object.values(fridge).reduce((sum, quantity) => sum + Math.max(0, quantity ?? 0), 0);
}

/** How many plates of `dish` the fridge can make. */
export function platesLeft(fridge: Fridge, dish: DishId): number {
  return Math.min(...dishInputs(dish).map((input) => Math.floor((fridge[input.item] ?? 0) / input.quantity)));
}

/** The fridge with one plate's ingredients taken out, or null when it hasn't got them. */
export function takeIngredients(fridge: Fridge, dish: DishId): Fridge | null {
  if (platesLeft(fridge, dish) < 1) return null;
  const next = { ...fridge };
  for (const { item, quantity } of dishInputs(dish)) {
    const left = (next[item] ?? 0) - quantity;
    if (left > 0) next[item] = left;
    else delete next[item];
  }
  return next;
}

export const SHIFT_IDS = ["lunch", "dinner"] as const;
export type ShiftId = (typeof SHIFT_IDS)[number];

export type RestaurantMenu = Record<ShiftId, DishId[]>;

export const STARTING_MENU: Readonly<RestaurantMenu> = { lunch: ["salad", "coleslaw", "bread"], dinner: ["stew", "pot_pie", "bread"] };
