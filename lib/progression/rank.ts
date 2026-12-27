export const GOLD_PER_XP = 10;

/** XP earned by staking `gold`. Fractions are dropped; a stake never costs XP. */
export function xpForWager(gold: number): number {
  if (!Number.isFinite(gold) || gold <= 0) return 0;
  return Math.floor(gold / GOLD_PER_XP);
}

export const RANK_TIERS = [
  { id: "bronze", name: "Bronze", from: 0, rewardGold: 0 },
  { id: "silver", name: "Silver", from: 2_500, rewardGold: 1_500 },
  { id: "platinum", name: "Platinum", from: 15_000, rewardGold: 3_000 },
  { id: "emerald", name: "Emerald", from: 50_000, rewardGold: 10_000 },
  { id: "diamond", name: "Diamond", from: 125_000, rewardGold: 25_000 },
  { id: "master", name: "Master", from: 300_000, rewardGold: 40_000 },
  { id: "grandmaster", name: "Grandmaster", from: 600_000, rewardGold: 75_000 },
  { id: "goat", name: "GOAT", from: 1_000_000, rewardGold: 100_000 },
] as const;

export type RankTierId = (typeof RANK_TIERS)[number]["id"];

export interface RankTier {
  number: number;
  id: RankTierId;
  name: string;
  from: number;
  rewardGold: number;
}

export const TOP_TIER = RANK_TIERS.length;

export function tierByNumber(number: number): RankTier {
  const at = Math.min(TOP_TIER, Math.max(1, Math.floor(Number.isFinite(number) ? number : 1)));
  const entry = RANK_TIERS[at - 1];
  return { number: at, id: entry.id, name: entry.name, from: entry.from, rewardGold: entry.rewardGold };
}

export function tierForPoints(points: number): RankTier {
  let number = 1;
  if (Number.isFinite(points)) {
    RANK_TIERS.forEach((tier, index) => {
      if (points >= tier.from) number = index + 1;
    });
  }
  return tierByNumber(number);
}

export interface RankProgress {
  points: number;
  tier: RankTier;
  /** The tier above, or null at GOAT. */
  nextTier: RankTier | null;
  intoTier: number;
  tierSpan: number;
  /** Points still needed for the next tier, or null at GOAT. */
  toNext: number | null;
  ratio: number;
}

export function rankProgress(points: number): RankProgress {
  const safe = Number.isFinite(points) && points > 0 ? Math.floor(points) : 0;
  const tier = tierForPoints(safe);
  const nextTier = tier.number < TOP_TIER ? tierByNumber(tier.number + 1) : null;
  const tierSpan = nextTier ? nextTier.from - tier.from : 0;
  const intoTier = nextTier ? safe - tier.from : 0;

  return {
    points: safe,
    tier,
    nextTier,
    intoTier,
    tierSpan,
    toNext: nextTier ? nextTier.from - safe : null,
    ratio: nextTier ? Math.min(1, intoTier / tierSpan) : 1,
  };
}

export interface TierReward {
  tier: RankTier;
  gold: number;
}

/** One big win can cross several tiers, and each one pays. */
export function rewardsBetween(fromTier: number, toTier: number): TierReward[] {
  const rewards: TierReward[] = [];
  for (let number = Math.floor(fromTier) + 1; number <= Math.min(TOP_TIER, Math.floor(toTier)); number += 1) {
    const tier = tierByNumber(number);
    rewards.push({ tier, gold: tier.rewardGold });
  }
  return rewards;
}

