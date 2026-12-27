import { type MachineProcessedItem } from "./machine-items";

/** The Fermenting Vat: a batch is sealed once and its value climbs the ladder until it is collected. */
export interface AgingTier {
  readonly tier: 1 | 2 | 3;
  readonly label: string;
  readonly durationMs: number;
  readonly multiplier: number;
  readonly stars: 1 | 2 | 3;
}

export const AGING_TIERS: readonly AgingTier[] = [
  { tier: 1, label: "Aged", durationMs: 10 * 60 * 1000, multiplier: 1.5, stars: 1 },
  { tier: 2, label: "Well-Aged", durationMs: 30 * 60 * 1000, multiplier: 2, stars: 2 },
  { tier: 3, label: "Artisan-Aged", durationMs: 60 * 60 * 1000, multiplier: 3, stars: 3 },
];

export function firstAgingTier(tiers: readonly AgingTier[] = AGING_TIERS): AgingTier {
  return tiers[0];
}

export const CELLAR_AGING_TIERS: readonly AgingTier[] = [
  { tier: 1, label: "Aged", durationMs: 60 * 60 * 1000, multiplier: 1.5, stars: 1 },
  { tier: 2, label: "Well-Aged", durationMs: 4 * 60 * 60 * 1000, multiplier: 2, stars: 2 },
  { tier: 3, label: "Cellar-Aged", durationMs: 12 * 60 * 60 * 1000, multiplier: 3, stars: 3 },
];

export const CELLAR_CAPACITY = 12;

export function vatTierForElapsed(
  elapsedMs: number,
  tiers: readonly AgingTier[] = AGING_TIERS,
): AgingTier | null {
  for (let i = tiers.length - 1; i >= 0; i -= 1) {
    if (elapsedMs >= tiers[i].durationMs) return tiers[i];
  }
  return null;
}

export function nextAgingTier(
  tier: AgingTier | null,
  tiers: readonly AgingTier[] = AGING_TIERS,
): AgingTier | null {
  const index = tier ? tiers.findIndex((t) => t.tier === tier.tier) : -1;
  return tiers[index + 1] ?? null;
}

export function msUntilAgingTier(elapsedMs: number, target: AgingTier): number {
  return Math.max(0, target.durationMs - elapsedMs);
}

export function agedGoldValue(baseGoldValue: number, tier: AgingTier): number {
  return Math.round(baseGoldValue * tier.multiplier);
}

/** Captured once at seal time; never re-derived from the catalogue or a live price at collection. */
export interface AgingManifest {
  readonly item: MachineProcessedItem;
  readonly quantity: number;
  readonly baseGoldValue: number;
  readonly sealedAt: string;
  /** Its own field because the database's guarded collect gates on it. */
  readonly readyAt: string;
}

export type VatStatus = "empty" | "aging" | "collectible";

export interface VatContainer {
  readonly machineId: string;
  readonly status: VatStatus;
  readonly manifest: AgingManifest | null;
  readonly currentTier: AgingTier | null;
  readonly nextTier: AgingTier | null;
  readonly msUntilNextTier: number | null;
  readonly collectibleGoldValue: number;
  readonly maxGoldValue: number;
}

export function toVatContainer(
  machine: { readonly id: string },
  manifest: AgingManifest | null,
  now: Date,
  tiers: readonly AgingTier[] = AGING_TIERS,
): VatContainer {
  if (!manifest) {
    return {
      machineId: machine.id,
      status: "empty",
      manifest: null,
      currentTier: null,
      nextTier: null,
      msUntilNextTier: null,
      collectibleGoldValue: 0,
      maxGoldValue: 0,
    };
  }

  const elapsedMs = Math.max(0, now.getTime() - Date.parse(manifest.sealedAt));
  const currentTier = vatTierForElapsed(elapsedMs, tiers);
  const nextTier = nextAgingTier(currentTier, tiers);
  const finalTier = tiers[tiers.length - 1];

  return {
    machineId: machine.id,
    status: currentTier ? "collectible" : "aging",
    manifest,
    currentTier,
    nextTier,
    msUntilNextTier: nextTier ? msUntilAgingTier(elapsedMs, nextTier) : null,
    collectibleGoldValue: currentTier ? agedGoldValue(manifest.baseGoldValue, currentTier) : 0,
    maxGoldValue: agedGoldValue(manifest.baseGoldValue, finalTier),
  };
}
