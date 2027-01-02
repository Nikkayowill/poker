import { FOOD_ITEMS, FOOD_ENERGY, type FoodItem } from "./energy";
import { FISH_SPECIES, isFishSpecies } from "./fishing";

export const LUNCH_CAPACITY = 3;
export const SNACKS = ["bread_bites", "seared_meat", "meat_sandwich"] as const;
export const SNACK_INGREDIENTS = { bread_bites: "1 Bread", seared_meat: "1 Meat", meat_sandwich: "1 Meat + 1 Bread" } as const;
export const GRILL_CHOICES = [...FISH_SPECIES, ...SNACKS] as const;
export const LUNCH_ITEMS = [...FOOD_ITEMS, "grilled_fish", ...SNACKS] as const;
export type LunchItem = typeof LUNCH_ITEMS[number];
export const LUNCH_ENERGY = { ...FOOD_ENERGY, grilled_fish: 10, bread_bites: 10, seared_meat: 12, meat_sandwich: 25 };
export const SNACK_LABEL = {
  grilled_fish: "Grilled Fish",
  bread_bites: "Bread Bites",
  seared_meat: "Seared Meat",
  meat_sandwich: "Meat Sandwich",
};

export type LunchAction =
  | { action: "grill"; item: typeof GRILL_CHOICES[number]; pack: boolean; fireId?: string }
  | { action: "pack"; item: FoodItem }
  | { action: "eat-lunch"; item: LunchItem };

export function lunchRecipe(action: LunchAction) {
  if (action.action !== "grill") return { meal: action.item, input: action.action === "pack" ? action.item : null };
  if (isFishSpecies(action.item)) return { meal: "grilled_fish", input: action.item } as const;
  return { meal: action.item, input: action.item === "bread_bites" ? "bread" : "meat" } as const;
}
