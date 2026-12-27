/** The Gold market: buying stock outright, permanently. */

import { STACKACRES_CATALOGUE, type StackAcresStock } from "./catalogue";

export const STACKACRES_SEED_MULTIPLE_TO_OWN = 50;

/**
 * What buying capacity costs, in Gold -- re-exported from catalogue.ts, which owns it because this module reads
 * that one and the reverse would be a cycle.
 */
export { STACKACRES_CAPACITY_PRICE, stackacresCapacityPrice } from "./catalogue";

export function stackacresStockPrice(stock: StackAcresStock): number {
  return STACKACRES_CATALOGUE[stock].seedCost * STACKACRES_SEED_MULTIPLE_TO_OWN;
}

export function stackacresStockOwnableOutright(stock: StackAcresStock): boolean {
  return STACKACRES_CATALOGUE[stock].ownableOutright;
}

/** Pays nothing back: a refund would make stock a place to park Gold. */
export const STACKACRES_RETIRE_REFUND = 0;

