/** What a bought animal gives over its working life, so the price can be read against it. */
import { LIVES, lifeSpan, stageOf, type KeptAnimal } from "./bloodlines";
import { STACKACRES_CATALOGUE, STACKACRES_FEED } from "./catalogue";
import { baseYieldQuantity, itemSellPrice, yieldItemOf } from "./items";
import { stackacresStockPrice } from "./market";

const PLAIN = { giving: 0, hardy: 0, gentle: 0 };

/**
 * Farm days a bought animal works before it earns its rest. It arrives grown, and only days the player is there count.
 * The least it can be: a Hardy one, which nobody can tell when buying, lasts a little longer.
 */
export function workingDays(kind: KeptAnimal): number {
  return lifeSpan(kind, 0) - LIVES[kind].growDays;
}

/** Where a bought animal is in its life after so many farm days of play. */
export function stageAfter(kind: KeptAnimal, daysHere: number) {
  return stageOf({ stock: kind, bornOn: -LIVES[kind].growDays, traits: PLAIN }, daysHere);
}

/** Gold one batch leaves in its prime after bought feed. Straw is grown, never bought, so it is not in here. */
export function batchProfit(kind: KeptAnimal): number {
  const { durationMs, hungerMs } = STACKACRES_CATALOGUE[kind];
  const feeds = hungerMs === null ? 0 : Math.floor(durationMs / hungerMs);
  const { cost, servings } = STACKACRES_FEED.feed_sack;
  return baseYieldQuantity(kind) * itemSellPrice(yieldItemOf(kind)!) - (feeds * cost) / servings;
}

/** Said beside "Buy to keep". The batches and the days are both needed: a cow fills few of her days with a batch. */
export function keepLine(kind: KeptAnimal): string {
  const batches = Math.ceil(stackacresStockPrice(kind) / batchProfit(kind));
  return `One you keep pays for itself in about ${batches} batches. It works at least ${workingDays(kind)} farm days that you play, then retires.`;
}
