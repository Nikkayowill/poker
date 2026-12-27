import { utcDayKey } from "@/lib/progression/streak";

export { utcDayKey };

export function utcWeekKey(date: Date): string {
  const midnight = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const isoWeekday = midnight.getUTCDay() === 0 ? 7 : midnight.getUTCDay();
  midnight.setUTCDate(midnight.getUTCDate() - (isoWeekday - 1));
  return utcDayKey(midnight);
}
