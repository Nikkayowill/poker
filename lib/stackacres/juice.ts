/**
 * Pure numbers and curves for tap feedback: the harvest pop, the crit flash and the barn flight. Phaser-free so
 * tests can reach it.
 */

import { STACKACRES_STOCK, } from "./catalogue";

export function critFlashLabel(multiplier: number): string {
  const safe = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
  const fixed = safe.toFixed(2).replace(/\.?0+$/, "");
  return `CRIT! x${fixed}`;
}

export const CRIT_SHAKE_DURATION_MS = 90;

export const GOLD_TICKER_DURATION_MS = 900;

export function goldTickerValue(total: number, t: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  if (!Number.isFinite(t) || t >= 1) return Math.floor(total);
  if (t <= 0) return 0;
  const eased = 1 - Math.pow(1 - t, 3);
  return Math.floor(total * eased);
}

export { STACKACRES_STOCK };
