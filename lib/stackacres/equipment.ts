/** The tool ladder. A rung is owned for good: never consumed, unequipped or sold back. */

import type { StackAcresShopLock } from "./shop-locks";

export const STACKACRES_TOOL_TIERS = ["trowel", "iron-shovel", "golden-spade"] as const;

export type StackAcresToolTier = (typeof STACKACRES_TOOL_TIERS)[number];

export const STACKACRES_STARTING_TIER: StackAcresToolTier = "trowel";

interface StackAcresToolTierDef extends StackAcresShopLock {
  label: string;
  blurb: string;
  price: number | null;
  sprite: string;
  icon: string;
  critChance: number;
  critBonus: number;
}

export const STACKACRES_TOOL_TIER_DEFS: Readonly<
  Record<StackAcresToolTier, StackAcresToolTierDef>
> = {
  trowel: {
    label: "Trowel",
    blurb: "The one in your back pocket. Gets lucky now and then.",
    price: null,
    sprite: "/stackacres-td/ui/items/tool-trowel.png",
    icon: "toolTrowel",
    critChance: 0.06,
    critBonus: 0.5,
  },
  "iron-shovel": {
    label: "Iron Shovel",
    blurb: "About 1 harvest in 7 brings in three quarters more. Your trowel only manages 1 in 16, and half more.",
    price: 45_000,
    sprite: "/stackacres-td/ui/items/tool-iron-shovel.png",
    icon: "toolIronShovel",
    critChance: 0.15,
    critBonus: 0.75,
    minimumMilestone: 1,
  },
  "golden-spade": {
    label: "Golden Spade",
    blurb: "1 harvest in 4 comes in double.",
    price: 250_000,
    sprite: "/stackacres-td/ui/items/tool-golden-spade.png",
    icon: "toolGoldenSpade",
    critChance: 0.25,
    critBonus: 1,
    minimumMilestone: 2,
  },
};

export function stackacresToolTierDef(tier: StackAcresToolTier): StackAcresToolTierDef {
  return STACKACRES_TOOL_TIER_DEFS[tier];
}

function isStackAcresToolTier(value: unknown): value is StackAcresToolTier {
  return typeof value === "string" && (STACKACRES_TOOL_TIERS as readonly string[]).includes(value);
}

/** Use this rather than a cast: a row can hold no tier, or one this build does not know, and must still load. */
export function toStackAcresToolTier(value: unknown): StackAcresToolTier {
  return isStackAcresToolTier(value) ? value : STACKACRES_STARTING_TIER;
}

function toolTierRank(tier: StackAcresToolTier): number {
  return STACKACRES_TOOL_TIERS.indexOf(tier);
}

export function nextToolTier(tier: StackAcresToolTier): StackAcresToolTier | null {
  return STACKACRES_TOOL_TIERS[toolTierRank(tier) + 1] ?? null;
}

export function toolUpgradePrice(tier: StackAcresToolTier): number | null {
  const next = nextToolTier(tier);
  return next ? (STACKACRES_TOOL_TIER_DEFS[next].price ?? null) : null;
}

export function rollHarvestCrit(
  tier: StackAcresToolTier,
  random: () => number,
  chanceOverride?: number,
): boolean {
  const chance = chanceOverride ?? STACKACRES_TOOL_TIER_DEFS[tier].critChance;
  return random() < chance;
}

export function __setTrowelCritChanceForTest(chance: number): void {
  STACKACRES_TOOL_TIER_DEFS.trowel.critChance = chance;
}

/** Floored to whole units, but at least one unit for a line with something in it. */
export function critBonusQuantity(lineQuantity: number, tier: StackAcresToolTier): number {
  if (!Number.isFinite(lineQuantity) || lineQuantity <= 0) return 0;
  const bonus = STACKACRES_TOOL_TIER_DEFS[tier].critBonus;
  if (!(bonus > 0)) return 0;
  return Math.max(1, Math.floor(lineQuantity * bonus));
}
