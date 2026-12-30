/**
 * Town Favor: Town Influence only grows, so a rung once reached is never lost. Discounts are basis points and
 * `applyDiscount` floors, so prices stay whole Gold and never reach 0.
 */

export interface InfluenceTierDef {
  readonly threshold: number;
  readonly label: string;
  readonly discountBps: number;
}

export const INFLUENCE_TIERS: readonly InfluenceTierDef[] = [
  { threshold: 0, label: "New Face", discountBps: 0 },
  { threshold: 25, label: "Familiar Face", discountBps: 300 },
  { threshold: 100, label: "Trusted Supplier", discountBps: 600 },
  { threshold: 300, label: "Town Favorite", discountBps: 1_000 },
  { threshold: 750, label: "Local Legend", discountBps: 1_500 },
] as const;

export function influenceTier(total: number): InfluenceTierDef {
  let current = INFLUENCE_TIERS[0];
  for (const tier of INFLUENCE_TIERS) {
    if (total >= tier.threshold) current = tier;
  }
  return current;
}

export function nextInfluenceTier(total: number): InfluenceTierDef | null {
  return INFLUENCE_TIERS.find((tier) => total < tier.threshold) ?? null;
}

/** What the town takes off now, and what the next rung is worth. */
export function townFavorLine(total: number): string {
  const { discountBps } = influenceTier(total);
  const next = nextInfluenceTier(total);
  const now = discountBps > 0 ? `${discountBps / 100}% off tools, cutters and feed in town.` : "";
  if (!next) return now;
  const more = `${(next.threshold - total).toLocaleString()} more Influence`;
  return now
    ? `${now} ${more} makes it ${next.discountBps / 100}%.`
    : `${more} gets you ${next.discountBps / 100}% off tools, cutters and feed in town.`;
}

export function crossedInfluenceTier(before: number, after: number): InfluenceTierDef | null {
  const reached = influenceTier(after);
  return reached.threshold > influenceTier(before).threshold ? reached : null;
}

/**
 * Discount the unit first, then multiply by quantity. Never apply it to `seedCost`: that is also the livestock
 * stake, and a refund of the full catalogue price would mint Gold.
 */
export function applyInfluenceDiscount(price: number, total: number): number {
  const bps = influenceTier(total).discountBps;
  if (bps <= 0) return price;
  const discounted = Math.floor((price * (10_000 - bps)) / 10_000);
  return Math.max(1, discounted);
}
