import type { PlayerProfile } from "./types";

export const BACKSTOP_GRANT = 1000;

export const BACKSTOP_COOLDOWN_MS = 12 * 60 * 60 * 1000;

export type BackstopState = "ready" | "cooldown" | "not-needed" | "unlimited";

export function backstopState(
  profile: PlayerProfile | null,
  now: Date,
  threshold: number,
): BackstopState | null {
  if (!profile) return null;
  if (profile.unlimitedGold) return "unlimited";
  if (profile.goldBalance >= threshold) return "not-needed";
  if (profile.lastBackstopAt && now.getTime() - Date.parse(profile.lastBackstopAt) < BACKSTOP_COOLDOWN_MS) {
    return "cooldown";
  }
  return "ready";
}
