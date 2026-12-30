/** What a bought animal gives over its working life, so the price can be read against it. */
import { LIVES, type KeptAnimal } from "./bloodlines";
import { STACKACRES_CATALOGUE, STACKACRES_FEED } from "./catalogue";
import { baseYieldQuantity, itemSellPrice, yieldItemOf } from "./items";
import { stackacresStockPrice } from "./market";

/** Gold one batch leaves in its prime after bought feed. Straw is grown, never bought, so it is not in here. */
export function batchProfit(kind: KeptAnimal): number {
  const { durationMs, hungerMs } = STACKACRES_CATALOGUE[kind];
  const feeds = hungerMs === null ? 0 : Math.floor(durationMs / hungerMs);
  const { cost, servings } = STACKACRES_FEED.feed_sack;
  return baseYieldQuantity(kind) * itemSellPrice(yieldItemOf(kind)!) - (feeds * cost) / servings;
}

/** Said beside "Buy to keep". At least, because a Hardy one lasts a little longer and nobody can tell when buying. */
export function keepLine(kind: KeptAnimal): string {
  const batches = Math.ceil(stackacresStockPrice(kind) / batchProfit(kind));
  return `One you keep pays for itself in about ${batches} batches. It gives at least ${LIVES[kind].batches}, then retires.`;
}
