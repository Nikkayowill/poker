/**
 * What the restaurant cooks, what it charges, and what sits in its fridge. Fish and game are never delivered; they
 * have to be caught.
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
  markup: 1.25,
  /** High enough that a plate of bought ingredients never pays for itself, tips and all, unless someone cooks it well. */
  deliveryMarkup: 1.9,
  dishesPerMenu: 4,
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

export const INGREDIENTS: readonly MachineItemId[] = [...new Set(DISH_IDS.flatMap((dish) => dishInputs(dish).map((input) => input.item)))];

export function isIngredient(value: string): value is MachineItemId {
  return (INGREDIENTS as readonly string[]).includes(value);
}

const DELIVERED = new Set<MachineItemId>([...STACKACRES_CROPS, "eggs", "milk", "flour"]);

export function deliveryPrice(item: MachineItemId): number | null {
  return isIngredient(item) && DELIVERED.has(item) ? Math.ceil(machineItemSellPrice(item) * MENU_RULES.deliveryMarkup) : null;
}

/** What one plate's ingredients cost delivered, or null when the Market doesn't carry one of them. */
export function deliveredCost(dish: DishId): number | null {
  let total = 0;
  for (const { item, quantity } of dishInputs(dish)) {
    const each = deliveryPrice(item);
    if (each === null) return null;
    total += each * quantity;
  }
  return total;
}

/** What a menu loses when its food is delivered, or null when nothing on it would. Fish and game are never delivered. */
export function deliveryLossLine(menu: readonly DishId[]): string | null {
  const losing = [...new Set(menu)].flatMap((dish) => {
    const cost = deliveredCost(dish);
    return cost !== null && cost > dishPrice(dish)
      ? [`${dishLabel(dish)} costs ${cost.toLocaleString()} and sells for ${dishPrice(dish).toLocaleString()}`]
      : [];
  });
  return losing.length === 0 ? null : `Delivered food loses Gold, before tips. ${losing.join(". ")}.`;
}

export type Fridge = Partial<Record<MachineItemId, number>>;

export function fridgeTotal(fridge: Fridge): number {
  return Object.values(fridge).reduce((sum, quantity) => sum + Math.max(0, quantity ?? 0), 0);
}

export function platesLeft(fridge: Fridge, dish: DishId): number {
  return Math.min(...dishInputs(dish).map((input) => Math.floor((fridge[input.item] ?? 0) / input.quantity)));
}

/** What the barn would add to a dish: plates beyond what the fridge makes alone, or what one plate still lacks with both. */
export function platesFromFarm(fridge: Fridge, barn: Fridge, dish: DishId): { more: number; missing: readonly RecipeInput[] } {
  const both: Fridge = {};
  for (const { item } of dishInputs(dish)) both[item] = (fridge[item] ?? 0) + (barn[item] ?? 0);
  const missing = dishInputs(dish)
    .map(({ item, quantity }) => ({ item, quantity: quantity - (both[item] ?? 0) }))
    .filter(({ quantity }) => quantity > 0);
  return { more: platesLeft(both, dish) - platesLeft(fridge, dish), missing };
}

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

export function onMenu(menu: RestaurantMenu, dish: DishId): boolean {
  return SHIFT_IDS.some((shift) => menu[shift].includes(dish));
}

export const STARTING_MENU: Readonly<RestaurantMenu> = { lunch: ["salad", "coleslaw", "bread"], dinner: ["stew", "pot_pie", "bread"] };
