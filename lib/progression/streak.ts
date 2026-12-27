export function utcDayKey(when: Date): string {
  return when.toISOString().slice(0, 10);
}

export function previousUtcDay(day: string): string {
  const asDate = new Date(`${day}T00:00:00.000Z`);
  asDate.setUTCDate(asDate.getUTCDate() - 1);
  return utcDayKey(asDate);
}

/** Idempotent by day, so it is safe to record before the credit is attempted. */
export function streakAfterClaim(
  lastClaimDay: string | null,
  currentStreak: number,
  today: string,
): number {
  const held = Math.max(1, Math.floor(currentStreak) || 1);
  if (!lastClaimDay) return 1;
  if (lastClaimDay === today) return held;
  if (lastClaimDay === previousUtcDay(today)) return held + 1;
  return 1;
}

export const STREAK_CAP_DAYS = 7;
export const STREAK_STEP = 0.25;

export function streakMultiplier(streak: number): number {
  const days = Math.min(Math.max(Math.floor(streak), 1), STREAK_CAP_DAYS);
  return 1 + STREAK_STEP * (days - 1);
}

/** The daily grant at a given streak, rounded to whole Gold. */
export function dailyGrantFor(baseGrant: number, streak: number): number {
  return Math.round(baseGrant * streakMultiplier(streak));
}

export function liveStreak(lastClaimDay: string | null, storedStreak: number, today: string): number {
  if (!lastClaimDay) return 0;
  if (lastClaimDay === today || lastClaimDay === previousUtcDay(today)) {
    return Math.max(0, Math.floor(storedStreak));
  }
  return 0;
}
