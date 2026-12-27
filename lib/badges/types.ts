/** Wire types live here because the store behind them is server-only. */

export interface ProfileBadge {
  badge: string;
  seasonId: string | null;
  awardedAt: string;
  label: string;
}

export interface ProfileBadgesPayload {
  badges: ProfileBadge[];
}
