/** Active scope: what the shop and plant UI show while the gather-craft-sell loop is being mastered at small scale. */

import { FISH_SPECIES } from "./fishing";
import type { MachineKind } from "./machines";
import type { MachineItemId } from "./machine-items";
import { type StackAcresLivestock, type StackAcresStock, isStackAcresCrop } from "./catalogue";

const STACKACRES_ACTIVE_LIVESTOCK: readonly StackAcresLivestock[] = ["hen", "pig", "cattle"];

export const STACKACRES_WORKSHOP_SHELF_ITEMS: readonly MachineItemId[] = [
  "eggs",
  "milk",
  "wool",
  "wheat",
  "corn",
  "flour",
  "cake",
  "bread",
  "stew",
  "salad",
  "biscuits",
  "pot_pie",
  "coleslaw",
  "cattle_feed",
  "meat_pie",
  "venison_stew",
  "fish_fry",
  "fish_chowder",
  "catfish_stew",
  // What the pond and the Vat and Loom give: held goods that sell, so each needs a row.
  ...FISH_SPECIES,
  "cheese",
  "cloth",
  "wool_blanket",
  "meat",
  "prime_venison",
  "pelt",
  "cured_pelt",
];

const STACKACRES_ACTIVE_MACHINES: readonly MachineKind[] = ["mill", "dairy", "loom", "oven", "stew_pot", "counter", "feed_silo", "barn"];

export function isActiveStock(stock: StackAcresStock): boolean {
  if (isStackAcresCrop(stock)) return true;
  return (STACKACRES_ACTIVE_LIVESTOCK as readonly string[]).includes(stock);
}

export function isActiveMachine(kind: MachineKind): boolean {
  return (STACKACRES_ACTIVE_MACHINES as readonly string[]).includes(kind);
}
