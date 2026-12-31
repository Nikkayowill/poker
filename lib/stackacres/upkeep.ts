/**
 * Land upkeep: a flat fee per bought acre per UTC day. Taken when the farm opens or off a payout, and clamped there,
 * so it never goes negative and never becomes debt. Animals, crop fields and the land a farm starts with are free.
 */

import { ACRE_UPKEEP_GOLD } from "./acres";
import { stackacresExchangeDay } from "./exchange";

export function stackacresUpkeepFee(acres: number): number {
  return Number.isFinite(acres) ? Math.max(0, Math.floor(acres)) * ACRE_UPKEEP_GOLD : 0;
}

export function stackacresUpkeepDue(acres: number, paidToday: number): number {
  return Math.max(0, stackacresUpkeepFee(acres) - Math.max(0, paidToday));
}

export const stackacresUpkeepDay = stackacresExchangeDay;

export interface StackAcresUpkeepState {
  fee: number;
  paidToday: number;
  due: number;
}

export function upkeepState(acres: number, paidToday: number): StackAcresUpkeepState {
  const fee = stackacresUpkeepFee(acres);
  const paid = Math.max(0, Math.min(paidToday, fee));
  return { fee, paidToday: paid, due: fee - paid };
}
