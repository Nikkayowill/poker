/**
 * Active scope: what the shop and plant UI show while the gather-craft-sell
 * loop is being mastered at small scale.
 *
 * NOT A DATA MODEL CHANGE. `STACKACRES_CATALOGUE`/`STACKACRES_STOCK` stay
 * total maps over every crop and livestock kind that has ever existed -- this
 * is a read-side filter only, consulted by the shop/plant surfaces and
 * nowhere else. A `homestead_units` row of a hidden stock keeps working
 * through every existing code path (harvest, feed, water, muck) exactly as
 * before; it just cannot be bought again once retired from the shelf. That is
 * what lets scope shrink and grow later without a migration or a stranded
 * unit.
 *
 * Crops were hidden for one pass while the base gather-craft-sell loop got
 * proven out with just Hen/Wheat Plot/Cattle; that's done, so all 22
 * `STACKACRES_CROPS` are back on the shelf. All three livestock kinds are
 * back too: the barn's Livestock tab shows every pen, locked ones greyed out
 * until their land is cleared.
 */

import { FISH_SPECIES } from "./fishing";
import type { MachineKind } from "./machines";
import type { MachineItemId } from "./machine-items";
import { type StackAcresLivestock, type StackAcresStock, isStackAcresCrop } from "./catalogue";

/** Livestock kept on the shelf this pass. */
export const STACKACRES_ACTIVE_LIVESTOCK: readonly StackAcresLivestock[] = ["hen", "pig", "cattle"];

/** Inventory items the Workshop sheet's shelf shows -- exactly what the
 *  active scope's loop actually produces: Eggs (Hens), Milk (Cattle), Wheat
 *  and Flour (the Mill), and what the kitchen bakes. Wool/Cheese/Cloth
 *  stay held and sellable (nothing here changes what a player can DO with
 *  them) but are left off this display list -- crop produce isn't on it
 *  either yet; this shelf list is unrelated to `isActiveStock` and wasn't
 *  part of the crop gate that just lifted. */
export const STACKACRES_WORKSHOP_SHELF_ITEMS: readonly MachineItemId[] = [
  "eggs",
  "milk",
  "wheat",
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
  // What the Deep Woods give.
  "meat",
  "prime_venison",
  "pelt",
  "cured_pelt",
];

/** Machine kinds kept on the Workshop sheet this pass. Mill (flour) and Dairy
 *  (milk, and now Cake) are the two the active livestock/crop set feeds; Loom
 *  (wool) and the Fermenting Vat (aged cheese) stay built but collapsed,
 *  since Pig/wool is out of scope and nothing in scope ever makes Cheese to
 *  age. */
export const STACKACRES_ACTIVE_MACHINES: readonly MachineKind[] = ["mill", "dairy", "oven", "stew_pot", "counter", "feed_silo"];

/** Whether `stock` is buyable/plantable in this pass. */
export function isActiveStock(stock: StackAcresStock): boolean {
  if (isStackAcresCrop(stock)) return true;
  return (STACKACRES_ACTIVE_LIVESTOCK as readonly string[]).includes(stock);
}

/** Whether `kind`'s card stays expanded on the Workshop sheet. */
export function isActiveMachine(kind: MachineKind): boolean {
  return (STACKACRES_ACTIVE_MACHINES as readonly string[]).includes(kind);
}
