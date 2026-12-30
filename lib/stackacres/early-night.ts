/**
 * One early bedtime for a new farm. The first beds are in by mid-morning and nothing grows before 6 AM, so the
 * farmer may turn in from noon, once ever. The server keeps the "once" in the secret ledger.
 */

import { canSleepAt } from "./clock";
import { isStackAcresCrop } from "./catalogue";
import type { StackAcresUnitSnapshot } from "./units";

export const EARLY_NIGHT_LEDGER_KEY = "early-first-night";
const EARLY_NIGHT_FROM_HOUR = 12;

type EarlyNightUnit = Pick<StackAcresUnitSnapshot, "stock" | "state" | "daysGrown">;

/** Every bed is sown today and needs nothing more before morning. Says nothing of whether it was used already. */
export function earlyNight(hour: number, units: readonly EarlyNightUnit[]): boolean {
  if (hour < EARLY_NIGHT_FROM_HOUR || canSleepAt(hour)) return false;
  const crops = units.filter((unit) => isStackAcresCrop(unit.stock));
  return crops.length > 0 && crops.every((unit) => unit.state === "working" && unit.daysGrown === 0);
}
