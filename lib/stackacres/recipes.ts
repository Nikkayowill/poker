/**
 * What a machine makes: raw items in, one processed item out. What a run pays is snapshotted when it starts, never
 * re-read from here at the end.
 */

import { machineItemSellPrice, type MachineItemId, type MachineProcessedItem } from "./machine-items";
import type { MachineKind } from "./machines";
import { hasEnough, type StackAcresInventory } from "./inventory";

export const RECIPE_IDS = [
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
export type RecipeId = (typeof RECIPE_IDS)[number];

export function isRecipeId(value: string): value is RecipeId {
  return (RECIPE_IDS as readonly string[]).includes(value);
}

export interface RecipeInput {
  readonly item: MachineItemId;
  readonly quantity: number;
}

interface RecipeDef {
  readonly label: string;
  readonly machine: MachineKind;
  readonly inputs: readonly RecipeInput[];
  readonly output: { readonly item: MachineProcessedItem; readonly quantity: number };
  /** Zero means instant: no queue row is written, so there is nothing to collect. */
  readonly processingMs: number;
}

export const RECIPE_CATALOGUE: Readonly<Record<RecipeId, RecipeDef>> = {
  flour: {
    label: "Flour",
    machine: "mill",
    inputs: [{ item: "wheat", quantity: 3 }],
    output: { item: "flour", quantity: 1 },
    processingMs: 0,
  },
  cheese: {
    label: "Cheese",
    machine: "dairy",
    inputs: [{ item: "milk", quantity: 3 }],
    output: { item: "cheese", quantity: 1 },
    processingMs: 0,
  },
  cloth: {
    label: "Cloth",
    machine: "loom",
    inputs: [{ item: "wool", quantity: 4 }],
    output: { item: "cloth", quantity: 1 },
    processingMs: 0,
  },
  cake: {
    label: "Cake",
    machine: "oven",
    inputs: [
      { item: "eggs", quantity: 2 },
      { item: "milk", quantity: 1 },
      { item: "flour", quantity: 1 },
    ],
    output: { item: "cake", quantity: 1 },
    processingMs: 45 * 1000,
  },
  bread: {
    label: "Bread",
    machine: "oven",
    inputs: [{ item: "flour", quantity: 1 }],
    output: { item: "bread", quantity: 2 },
    processingMs: 30 * 1000,
  },
  stew: {
    label: "Hearty Stew",
    machine: "stew_pot",
    inputs: [
      { item: "potato", quantity: 2 },
      { item: "carrot", quantity: 2 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "stew", quantity: 1 },
    processingMs: 0,
  },
  salad: {
    label: "Garden Salad",
    machine: "counter",
    inputs: [
      { item: "lettuce", quantity: 2 },
      { item: "spinach", quantity: 1 },
      { item: "radish", quantity: 1 },
    ],
    output: { item: "salad", quantity: 1 },
    processingMs: 0,
  },
  cattle_feed: {
    label: "Cattle Feed",
    machine: "mill",
    inputs: [{ item: "corn", quantity: 1 }],
    output: { item: "cattle_feed", quantity: 4 },
    processingMs: 0,
  },
  biscuits: {
    label: "Biscuits",
    machine: "oven",
    inputs: [
      { item: "flour", quantity: 2 },
      { item: "eggs", quantity: 1 },
    ],
    output: { item: "biscuits", quantity: 4 },
    processingMs: 30 * 1000,
  },
  pot_pie: {
    label: "Pot Pie",
    machine: "oven",
    inputs: [
      { item: "flour", quantity: 1 },
      { item: "potato", quantity: 2 },
      { item: "carrot", quantity: 1 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "pot_pie", quantity: 1 },
    processingMs: 45 * 1000,
  },
  coleslaw: {
    label: "Coleslaw",
    machine: "counter",
    inputs: [
      { item: "cabbage", quantity: 2 },
      { item: "carrot", quantity: 1 },
    ],
    output: { item: "coleslaw", quantity: 1 },
    processingMs: 0,
  },
  wool_blanket: {
    label: "Wool Blanket",
    machine: "loom",
    inputs: [{ item: "cloth", quantity: 2 }],
    output: { item: "wool_blanket", quantity: 1 },
    processingMs: 0,
  },
  meat_pie: {
    label: "Hearty Meat Pie",
    machine: "oven",
    inputs: [
      { item: "flour", quantity: 1 },
      { item: "meat", quantity: 2 },
      { item: "potato", quantity: 1 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "meat_pie", quantity: 1 },
    processingMs: 45 * 1000,
  },
  venison_stew: {
    label: "Venison Stew",
    machine: "stew_pot",
    inputs: [
      { item: "prime_venison", quantity: 1 },
      { item: "meat", quantity: 1 },
      { item: "potato", quantity: 2 },
      { item: "carrot", quantity: 2 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "venison_stew", quantity: 1 },
    processingMs: 0,
  },
  cured_pelt: {
    label: "Cured Pelt",
    machine: "counter",
    inputs: [{ item: "pelt", quantity: 1 }],
    output: { item: "cured_pelt", quantity: 1 },
    processingMs: 0,
  },
  fish_fry: {
    label: "Fish Fry",
    machine: "stew_pot",
    inputs: [
      { item: "bluegill", quantity: 3 },
      { item: "flour", quantity: 1 },
    ],
    output: { item: "fish_fry", quantity: 1 },
    processingMs: 0,
  },
  fish_chowder: {
    label: "Fish Chowder",
    machine: "stew_pot",
    inputs: [
      { item: "trout", quantity: 2 },
      { item: "potato", quantity: 2 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "fish_chowder", quantity: 1 },
    processingMs: 0,
  },
  catfish_stew: {
    label: "Catfish Stew",
    machine: "stew_pot",
    inputs: [
      { item: "catfish", quantity: 1 },
      { item: "potato", quantity: 2 },
      { item: "onion", quantity: 1 },
      { item: "carrot", quantity: 1 },
    ],
    output: { item: "catfish_stew", quantity: 1 },
    processingMs: 0,
  },
};

export const RECIPE_VERB: Readonly<Record<RecipeId, string>> = {
  flour: "Grind",
  cheese: "Make",
  cloth: "Weave",
  cake: "Bake",
  bread: "Bake",
  stew: "Cook",
  salad: "Toss",
  cattle_feed: "Grind",
  biscuits: "Bake",
  pot_pie: "Bake",
  coleslaw: "Chop",
  wool_blanket: "Weave",
  meat_pie: "Bake",
  venison_stew: "Cook",
  cured_pelt: "Cure",
  fish_fry: "Cook",
  fish_chowder: "Cook",
  catfish_stew: "Cook",
};

export function isInstantRecipe(recipe: RecipeId): boolean {
  return RECIPE_CATALOGUE[recipe].processingMs === 0;
}

export const MAX_RUN_BATCHES = 20;

export const MAX_INSTANT_BATCHES = 50;

export function maxBatchesFor(recipe: RecipeId): number {
  if (RECIPE_CATALOGUE[recipe].machine === "mill") return MAX_RUN_BATCHES;
  return isInstantRecipe(recipe) ? MAX_INSTANT_BATCHES : MAX_RUN_BATCHES;
}

export function batchesAvailable(
  recipe: RecipeId,
  held: (item: MachineItemId) => number,
): number {
  const def = RECIPE_CATALOGUE[recipe];
  const fits = Math.min(...def.inputs.map((input) => Math.floor(held(input.item) / input.quantity)));
  return Math.max(0, Math.min(maxBatchesFor(recipe), fits));
}

export function scaledInputs(recipe: RecipeId, batches: number): readonly RecipeInput[] {
  return RECIPE_CATALOGUE[recipe].inputs.map((input) => ({ item: input.item, quantity: input.quantity * batches }));
}

const RECIPES_BY_MACHINE = new Map<MachineKind, RecipeId[]>();
for (const id of RECIPE_IDS) {
  const { machine } = RECIPE_CATALOGUE[id];
  const made = RECIPES_BY_MACHINE.get(machine);
  if (made) made.push(id);
  else RECIPES_BY_MACHINE.set(machine, [id]);
}
const NO_RECIPES: readonly RecipeId[] = [];

export function recipesForMachine(kind: MachineKind): readonly RecipeId[] {
  return RECIPES_BY_MACHINE.get(kind) ?? NO_RECIPES;
}

export function canStartRecipe(inventory: StackAcresInventory, recipe: RecipeId): boolean {
  return RECIPE_CATALOGUE[recipe].inputs.every((input) => hasEnough(inventory, input.item, input.quantity));
}

export function recipeRawGoldValue(recipe: RecipeId): number {
  const def = RECIPE_CATALOGUE[recipe];
  const perBatch = def.inputs.reduce(
    (total, input) => total + machineItemSellPrice(input.item) * input.quantity,
    0,
  );
  return perBatch / def.output.quantity;
}
