import { FOOD_ITEMS, FOOD_ENERGY, type FoodItem } from "./energy";
import type { FishSpecies } from "./fishing";

export const LUNCH_CAPACITY = 3;
export const LUNCH_ITEMS = [...FOOD_ITEMS, "grilled_fish"] as const;
export type LunchItem = typeof LUNCH_ITEMS[number];
export const LUNCH_ENERGY = { ...FOOD_ENERGY, grilled_fish: 10 };

export type LunchAction =
  | { action: "grill"; item: FishSpecies; pack: boolean }
  | { action: "pack"; item: FoodItem }
  | { action: "eat-lunch"; item: LunchItem };
