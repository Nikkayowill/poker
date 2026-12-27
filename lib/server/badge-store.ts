import "server-only";
import type { ProfileBadge } from "@/lib/badges/types";
import { achievementTitle, grantedCodes } from "./achievement-store";
import { adminClient } from "./supabase-admin";

const SEASON_BADGE_PATTERN = /^season-(\d{4}-\d{2})-rank-(\d+)$/;
const ACHIEVEMENT_BADGE_PREFIX = "achievement-";

interface BadgeRow {
  badge: string;
  seasonId: string | null;
  awardedAt: string;
}

async function labelFor(badge: string): Promise<string> {
  const seasonMatch = badge.match(SEASON_BADGE_PATTERN);
  if (seasonMatch) {
    const [, month, rank] = seasonMatch;
    return `Season ${month} · Rank #${rank}`;
  }
  if (badge.startsWith(ACHIEVEMENT_BADGE_PREFIX)) {
    const code = badge.slice(ACHIEVEMENT_BADGE_PREFIX.length);
    const title = await achievementTitle(code);
    if (title) return title;
  }
  return badge;
}

async function readRows(profileId: string): Promise<BadgeRow[]> {
  const supabase = adminClient();
  if (!supabase) {
    const granted = await grantedCodes(profileId);
    return [...granted.entries()].map(([code, awardedAt]) => ({
      badge: `${ACHIEVEMENT_BADGE_PREFIX}${code}`,
      seasonId: null,
      awardedAt,
    }));
  }

  const { data, error } = await supabase
    .from("profile_badges")
    .select("badge, season_id, awarded_at")
    .eq("profile_id", profileId)
    .order("awarded_at", { ascending: false });
  if (error) throw new Error(`Could not load your badges: ${error.message}`);
  return (data ?? []).map((row) => ({
    badge: String(row.badge),
    seasonId: (row.season_id as string | null) ?? null,
    awardedAt: String(row.awarded_at),
  }));
}

export async function getProfileBadges(profileId: string): Promise<ProfileBadge[]> {
  const rows = await readRows(profileId);
  rows.sort((a, b) => (a.awardedAt < b.awardedAt ? 1 : a.awardedAt > b.awardedAt ? -1 : 0));

  return Promise.all(rows.map(async (row) => ({
    badge: row.badge,
    seasonId: row.seasonId,
    awardedAt: row.awardedAt,
    label: await labelFor(row.badge),
  })));
}
