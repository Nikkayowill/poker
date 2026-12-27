export const STAKES_TIERS = ["1k", "5k", "10k", "25k", "50k", "100k", "250k", "500k"] as const;

export type StakesTier = (typeof STAKES_TIERS)[number];

export interface TierConfig {
  label: string;
  smallBlind: number;
  bigBlind: number;
  minBuyIn: number;
  maxBuyIn: number;
}

export const TIER_CONFIG: Record<StakesTier, TierConfig> = {
  "1k": { label: "1,000", smallBlind: 5, bigBlind: 10, minBuyIn: 1000, maxBuyIn: 1000 },
  "5k": { label: "5,000", smallBlind: 25, bigBlind: 50, minBuyIn: 5000, maxBuyIn: 5000 },
  "10k": { label: "10,000", smallBlind: 50, bigBlind: 100, minBuyIn: 10000, maxBuyIn: 10000 },
  "25k": { label: "25,000", smallBlind: 125, bigBlind: 250, minBuyIn: 25000, maxBuyIn: 25000 },
  "50k": { label: "50,000", smallBlind: 250, bigBlind: 500, minBuyIn: 50000, maxBuyIn: 50000 },
  "100k": { label: "100,000", smallBlind: 500, bigBlind: 1000, minBuyIn: 100000, maxBuyIn: 100000 },
  "250k": { label: "250,000", smallBlind: 1250, bigBlind: 2500, minBuyIn: 250000, maxBuyIn: 250000 },
  "500k": { label: "500,000", smallBlind: 2500, bigBlind: 5000, minBuyIn: 500000, maxBuyIn: 500000 },
};

export const CHEAPEST_TIER: StakesTier = "1k";

export function isStakesTier(value: unknown): value is StakesTier {
  return typeof value === "string" && value in TIER_CONFIG;
}

/** Every tier has its own blinds, so they name it. */
export function tierForBlinds(smallBlind: number, bigBlind: number): StakesTier | null {
  return STAKES_TIERS.find((tier) => TIER_CONFIG[tier].smallBlind === smallBlind && TIER_CONFIG[tier].bigBlind === bigBlind) ?? null;
}

export function clampBuyIn(tier: StakesTier, amount: number): number {
  const config = TIER_CONFIG[tier];
  if (!Number.isFinite(amount)) return config.minBuyIn;
  return Math.min(config.maxBuyIn, Math.max(config.minBuyIn, Math.round(amount)));
}
