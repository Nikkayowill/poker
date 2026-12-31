/** The open town order, told where its goods are made and gathered. */

import type { StackAcresContractRow } from "./contracts";
import { FISH, FISH_DEPTH, isFishSpecies } from "./fishing";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { machineItemLabel, machineItemNoun, type MachineItemId } from "./machine-items";
import { RECIPE_CATALOGUE, RECIPE_IDS, type RecipeInput } from "./recipes";
import { whereToGet } from "./resource-guide";

type Order = Pick<StackAcresContractRow, "item" | "quantity" | "status">;

const LIES = { surface: "near the surface", midwater: "in midwater", bottom: "near the bottom" } as const;
const BITES = { any: "day or night", day: "by day", night: "after dark" } as const;

function listed(parts: readonly string[]): string {
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
}

/** Everything it takes to make what an order is still short of. Null for a good nothing makes. */
function makings(order: Order, held: StackAcresInventory): RecipeInput[] | null {
  const id = RECIPE_IDS.find((each) => RECIPE_CATALOGUE[each].output.item === order.item);
  if (!id) return null;
  const { inputs, output } = RECIPE_CATALOGUE[id];
  const batches = Math.ceil(Math.max(0, order.quantity - inventoryQuantity(held, order.item)) / output.quantity);
  return inputs.map(({ item, quantity }) => ({ item, quantity: quantity * batches }));
}

/** What an order still needs and how to get it. Null once it can be delivered. */
export function orderHelp(order: Order, held: StackAcresInventory): string | null {
  const short = order.quantity - inventoryQuantity(held, order.item);
  if (short <= 0) return null;
  const parts = [`Need ${short.toLocaleString("en-US")} more ${machineItemNoun(order.item, short)}.`];
  const where = order.item === "flour" ? "Grind wheat in the Workshop." : whereToGet(order.item);
  if (where) parts.push(where);
  if (isFishSpecies(order.item)) parts.push(`Best ${LIES[FISH_DEPTH[order.item]]}, ${BITES[FISH[order.item].when]}.`);
  const inputs = makings(order, held);
  if (inputs) {
    const missing = inputs
      .map(({ item, quantity }) => ({ item, short: quantity - inventoryQuantity(held, item) }))
      .filter((input) => input.short > 0);
    parts.push(missing.length > 0 ? `You're short of ${listed(missing.map((input) => machineItemLabel(input.item, input.short)))}.` : "You have what it takes.");
  }
  return parts.join(" ");
}

/** Said as a good comes in: how far along it puts the open order. Null when the order has no use for it. */
export function orderProgress(order: Order | null, item: MachineItemId, held: StackAcresInventory): string | null {
  if (order?.status !== "open") return null;
  const have = inventoryQuantity(held, item);
  const wanted = `The town wants ${machineItemLabel(order.item, order.quantity)}`;
  if (item === order.item) {
    return have >= order.quantity ? `${wanted}, and you have ${order.quantity === 1 ? "it" : "them"}. Deliver on the Supply Board.` : `${wanted}. You have ${have.toLocaleString("en-US")}.`;
  }
  const need = makings(order, held)?.find((input) => input.item === item)?.quantity ?? 0;
  if (need === 0) return null;
  const takes = `${wanted}. That takes ${machineItemLabel(item, need)}`;
  return have >= need ? `${takes}, and you have enough.` : `${takes}. You have ${have.toLocaleString("en-US")}.`;
}
