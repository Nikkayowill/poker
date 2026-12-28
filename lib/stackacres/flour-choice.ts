/** A read-only comparison. Only flour in the barn can be baked at home or delivered. */
import type { StackAcresContractRow } from "./contracts";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import type { StackAcresMachineSnapshot } from "./machines";
import { scaledInputs, type RecipeId } from "./recipes";
import type { RestaurantState } from "./restaurant";
import { fridgeTotal, MENU_RULES } from "./restaurant-menu";

export function flourChoices(
  inventory: StackAcresInventory,
  contract: StackAcresContractRow | null,
  machines: readonly Pick<StackAcresMachineSnapshot, "kind" | "status">[],
  bakery: { owned: boolean; state: Pick<RestaurantState, "fridge"> | null } | null,
) {
  const fridge = bakery?.owned && bakery.state?.fridge;
  return {
    held: inventoryQuantity(inventory, "flour"),
    order: contract?.status === "open" && contract.item === "flour" ? contract : null,
    oven: machines.find((machine) => machine.kind === "oven")?.status ?? null,
    bakery: fridge ? {
      stored: fridge.flour ?? 0,
      room: Math.max(0, MENU_RULES.fridgeHolds - fridgeTotal(fridge)),
    } : null,
  };
}

export type FlourChoices = ReturnType<typeof flourChoices>;

export function flourFor(recipe: RecipeId, batches = 1): number {
  return scaledInputs(recipe, batches).find((input) => input.item === "flour")?.quantity ?? 0;
}

export function afterFlourSpend({ held, order }: FlourChoices, amount: number) {
  if (amount <= 0 || amount > held) return null;
  const remaining = held - amount;
  return { remaining, short: order ? Math.max(0, order.quantity - remaining) : null };
}
