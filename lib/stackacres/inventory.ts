/**
 * A player's stock of processing-track items. Only the server's row-locking RPC (`adjustStackAcresInventory`)
 * writes a quantity.
 */

import type { MachineItemId } from "./machine-items";

export type StackAcresInventory = Partial<Record<MachineItemId, number>>;

export function emptyInventory(): StackAcresInventory {
  return {};
}

export function inventoryQuantity(inventory: StackAcresInventory, item: MachineItemId): number {
  return inventory[item] ?? 0;
}

export function hasEnough(
  inventory: StackAcresInventory,
  item: MachineItemId,
  quantity: number,
): boolean {
  return inventoryQuantity(inventory, item) >= quantity;
}

export function addToInventory(
  inventory: StackAcresInventory,
  item: MachineItemId,
  quantity: number,
): StackAcresInventory {
  if (quantity <= 0) return inventory;
  return { ...inventory, [item]: inventoryQuantity(inventory, item) + quantity };
}

/** Null means refuse: there is not enough, so change nothing. */
export function removeFromInventory(
  inventory: StackAcresInventory,
  item: MachineItemId,
  quantity: number,
): StackAcresInventory | null {
  if (quantity <= 0) return inventory;
  const held = inventoryQuantity(inventory, item);
  if (held < quantity) return null;
  return { ...inventory, [item]: held - quantity };
}
