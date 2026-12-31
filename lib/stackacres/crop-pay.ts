/**
 * What the town counters pay for crops in one real day: the full price up to a line, then a share of it. The line is
 * the player's, across all of their farms. The database works out the same sum in `record_stackacres_sale_v2`.
 */

import { untilNextExchangeDay } from "./exchange";

export const CROP_FULL_PAY_GOLD = 50_000;
export const CROP_PAY_AFTER_PERCENT = 60;

/** Crop Gold a player has sold at the counters on one real day. */
export interface CropSales {
  readonly day: string;
  readonly gold: number;
}

export function cropSaleGold(price: number, quantity: number, soldToday: number): number {
  const atFull = Math.min(quantity, Math.ceil(Math.max(0, CROP_FULL_PAY_GOLD - soldToday) / price));
  if (atFull === quantity) return price * quantity;
  return atFull * price + Math.max(1, Math.floor(((quantity - atFull) * price * CROP_PAY_AFTER_PERCENT) / 100));
}

/** Said at the counter from half way to the line, or when selling everything on hand would cross it. */
export function cropPayNote(soldToday: number, wouldSell: number, now: Date): string | null {
  const line = CROP_FULL_PAY_GOLD.toLocaleString("en-US");
  if (soldToday >= CROP_FULL_PAY_GOLD) {
    return `You've sold over ${line} Gold of crops today, so the town pays ${CROP_PAY_AFTER_PERCENT}% for more. Full price is back in ${untilNextExchangeDay(now)}. Cooked goods still sell at full price.`;
  }
  if (soldToday < CROP_FULL_PAY_GOLD / 2 && soldToday + wouldSell <= CROP_FULL_PAY_GOLD) return null;
  return `The town pays full price for your first ${line} Gold of crops each real day, on all your farms together, then ${CROP_PAY_AFTER_PERCENT}%. You've sold ${soldToday.toLocaleString("en-US")} today.`;
}
