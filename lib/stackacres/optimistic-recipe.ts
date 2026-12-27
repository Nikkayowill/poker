/**
 * Shows an instant recipe's conversion at once and puts it back if the server refuses. The server's own check runs
 * under a row lock.
 */

import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { RECIPE_CATALOGUE, type RecipeId } from "./recipes";
import type { MachineItemId } from "./machine-items";

export interface OptimisticRecipeApplied {
  ok: true;
  next: StackAcresInventory;
  rollback: () => StackAcresInventory;
}

export interface OptimisticRecipeRefused {
  ok: false;
  item: MachineItemId;
  shortfall: number;
}

export type OptimisticRecipeResult = OptimisticRecipeApplied | OptimisticRecipeRefused;

export function applyRecipeOptimistically(
  inventory: StackAcresInventory,
  recipe: RecipeId,
  batches = 1,
): OptimisticRecipeResult {
  const def = RECIPE_CATALOGUE[recipe];

  for (const input of def.inputs) {
    const held = inventoryQuantity(inventory, input.item);
    const need = input.quantity * batches;
    if (held < need) {
      return { ok: false, item: input.item, shortfall: need - held };
    }
  }

  const snapshot: StackAcresInventory = { ...inventory };
  const next: StackAcresInventory = { ...inventory };
  for (const input of def.inputs) {
    next[input.item] = inventoryQuantity(next, input.item) - input.quantity * batches;
  }
  next[def.output.item] = inventoryQuantity(next, def.output.item) + def.output.quantity * batches;

  return { ok: true, next, rollback: () => ({ ...snapshot }) };
}
