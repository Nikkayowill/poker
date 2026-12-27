/**
 * Land Maintenance: what holding cleared ground costs per UTC day. Skimmed off a payout and clamped at it, so it
 * never goes negative and never becomes debt.
 */

import { ACRE_UPKEEP_GOLD } from "./acres";
import { stackacresExchangeDay } from "./exchange";

export const STACKACRES_UPKEEP_FREE_PLOTS = 3;

export const STACKACRES_UPKEEP_BASE_FEE = 25;

export const STACKACRES_UPKEEP_EXPONENT = 1.5;

export function stackacresUpkeepFee(plots: number, acres = 0): number {
  const acreFee = Number.isFinite(acres) ? Math.max(0, Math.floor(acres)) * ACRE_UPKEEP_GOLD : 0;
  if (!Number.isFinite(plots)) return acreFee;
  const chargeable = Math.floor(plots) - STACKACRES_UPKEEP_FREE_PLOTS;
  if (chargeable <= 0) return acreFee;
  return Math.round(STACKACRES_UPKEEP_BASE_FEE * chargeable ** STACKACRES_UPKEEP_EXPONENT) + acreFee;
}

export function stackacresUpkeepDue(plots: number, paidToday: number, acres = 0): number {
  return Math.max(0, stackacresUpkeepFee(plots, acres) - Math.max(0, paidToday));
}

export const stackacresUpkeepDay = stackacresExchangeDay;

export interface StackAcresUpkeepState {
  plots: number;
  fee: number;
  paidToday: number;
  due: number;
}

export function upkeepState(plots: number, paidToday: number, acres = 0): StackAcresUpkeepState {
  const fee = stackacresUpkeepFee(plots, acres);
  const paid = Math.max(0, Math.min(paidToday, fee));
  return { plots: Math.max(0, Math.floor(plots)), fee, paidToday: paid, due: fee - paid };
}
