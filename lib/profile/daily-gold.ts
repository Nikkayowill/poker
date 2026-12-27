import type { PlayerProfile } from "./types";

export function isSameUtcDay(a: Date, b: Date): boolean {
  return a.getUTCFullYear() === b.getUTCFullYear()
    && a.getUTCMonth() === b.getUTCMonth()
    && a.getUTCDate() === b.getUTCDate();
}

export type DailyGoldState = "ready" | "claimed" | "guest" | "unlimited";

export function dailyGoldState(profile: PlayerProfile | null, now: Date): DailyGoldState | null {
  if (!profile) return null;
  if (profile.unlimitedGold) return "unlimited";
  if (!profile.isRegistered) return "guest";
  if (profile.lastDailyClaimAt && isSameUtcDay(new Date(profile.lastDailyClaimAt), now)) return "claimed";
  return "ready";
}
