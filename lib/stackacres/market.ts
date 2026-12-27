/** The Gold market: buying stock outright, permanently. */

import { STACKACRES_CATALOGUE, type StackAcresStock } from "./catalogue";

export const STACKACRES_SEED_MULTIPLE_TO_OWN = 50;

export function stackacresStockPrice(stock: StackAcresStock): number {
  return STACKACRES_CATALOGUE[stock].seedCost * STACKACRES_SEED_MULTIPLE_TO_OWN;
}

export function stackacresStockOwnableOutright(stock: StackAcresStock): boolean {
  return STACKACRES_CATALOGUE[stock].ownableOutright;
}

