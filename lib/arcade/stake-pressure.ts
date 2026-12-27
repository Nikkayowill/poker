export type StakePressure = 0 | 1 | 2 | 3;

export const STAKE_PRESSURE_STEPS = [10_000, 100_000, 1_000_000] as const;

export function stakePressure(wager: number): StakePressure {
  if (wager >= STAKE_PRESSURE_STEPS[2]) return 3;
  if (wager >= STAKE_PRESSURE_STEPS[1]) return 2;
  if (wager >= STAKE_PRESSURE_STEPS[0]) return 1;
  return 0;
}

export const STAKE_PRESSURE_LABELS: Record<StakePressure, string> = {
  0: "Standard rules",
  1: "High stakes",
  2: "Big stakes",
  3: "Top stakes",
};

export function stakePressureThreshold(pressure: StakePressure): string {
  if (pressure === 0) return "";
  const step = STAKE_PRESSURE_STEPS[pressure - 1];
  return step >= 1_000_000 ? `${step / 1_000_000}M+` : `${step / 1000}k+`;
}

export interface TierLadder<T extends string> {
  tiers: readonly T[];
  minTierByPressure: readonly [number, number, number, number];
}

export function lowestTierFor<T extends string>(ladder: TierLadder<T>, wager: number): T {
  return ladder.tiers[ladder.minTierByPressure[stakePressure(wager)]];
}

export function tierAllowedFor<T extends string>(ladder: TierLadder<T>, tier: T, wager: number): boolean {
  const index = ladder.tiers.indexOf(tier);
  return index >= ladder.minTierByPressure[stakePressure(wager)];
}
