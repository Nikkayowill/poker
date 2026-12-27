import "server-only";
import { rankProgress, xpForWager, type TierReward } from "@/lib/progression/rank";
import { rankPointsFrom, summarizeSoloEarnings } from "@/lib/progression/solo-earnings";
import { liveStreak, streakAfterClaim, utcDayKey } from "@/lib/progression/streak";
import type { ProgressionSnapshot } from "@/lib/progression/types";
import type { PlayerProfile } from "@/lib/profile/types";
import { readSoloState, type SoloState } from "./solo-earnings-store";
import { adminClient } from "./supabase-admin";

/** Lifetime wagered and the daily streak. Rank comes from solo-earnings-store.ts. */

export type { ProgressionSnapshot };

export interface WagerAward {
  tierUps: TierReward[];
  /** Gold actually credited for those tiers. */
  goldAwarded: number;
  xpAwarded: number;
  progression: ProgressionSnapshot;
  profile: PlayerProfile | null;
}

interface ProgressionRow {
  xp: number;
  lifetimeWagered: number;
  streak: number;
  lastClaimDay: string | null;
}

const EMPTY_ROW: ProgressionRow = { xp: 0, lifetimeWagered: 0, streak: 0, lastClaimDay: null };

declare global {
  var __riverRoomProgression: Map<string, ProgressionRow> | undefined;
}

const memoryProgression = globalThis.__riverRoomProgression ?? new Map<string, ProgressionRow>();
globalThis.__riverRoomProgression = memoryProgression;

export function __resetProgressionMemory(): void {
  memoryProgression.clear();
}

function toSnapshot(row: ProgressionRow, solo: SoloState, now: Date): ProgressionSnapshot {
  return {
    ...rankProgress(rankPointsFrom(solo.base, solo.byBand)),
    lifetimeWagered: row.lifetimeWagered,
    soloEarnings: summarizeSoloEarnings(solo.byBand),
    // Through liveStreak: a stored 9 is not a nine-day streak if the last claim was a week ago.
    streak: liveStreak(row.lastClaimDay, row.streak, utcDayKey(now)),
    lastClaimDay: row.lastClaimDay,
  };
}

async function readRow(profileId: string): Promise<ProgressionRow> {
  const supabase = adminClient();
  if (!supabase) return memoryProgression.get(profileId) ?? EMPTY_ROW;

  const { data, error } = await supabase
    .from("player_progression")
    .select("xp, lifetime_wagered, streak, last_claim_day")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not load progression: ${error.message}`);
  // No row is not an error: a player who has never wagered is Bronze, which
  // rankProgress(0) renders from nothing at all.
  if (!data) return EMPTY_ROW;
  return {
    xp: Number(data.xp),
    lifetimeWagered: Number(data.lifetime_wagered),
    streak: Number(data.streak),
    lastClaimDay: data.last_claim_day ? String(data.last_claim_day) : null,
  };
}

export async function getProgression(
  profileId: string,
  now: Date = new Date(),
): Promise<ProgressionSnapshot> {
  const [row, solo] = await Promise.all([readRow(profileId), readSoloState(profileId)]);
  return toSnapshot(row, solo, now);
}

export async function awardWager(
  profileId: string,
  _token: string | null,
  goldStaked: number,
  now: Date = new Date(),
): Promise<WagerAward | null> {
  const xp = xpForWager(goldStaked);
  if (xp <= 0) return null;

  try {
    const supabase = adminClient();
    if (!supabase) {
      const current = memoryProgression.get(profileId) ?? EMPTY_ROW;
      memoryProgression.set(profileId, {
        ...current,
        xp: current.xp + xp,
        lifetimeWagered: current.lifetimeWagered + Math.floor(goldStaked),
      });
    } else {
      const { error } = await supabase.rpc("award_progression_xp", {
        p_profile_id: profileId,
        p_xp: xp,
        p_wagered: Math.floor(goldStaked),
      });
      if (error) throw new Error(`Could not award XP: ${error.message}`);
    }

    const [row, solo] = await Promise.all([readRow(profileId), readSoloState(profileId)]);
    return { tierUps: [], goldAwarded: 0, xpAwarded: xp, progression: toSnapshot(row, solo, now), profile: null };
  } catch (error) {
    console.error("progression.award_wager_failed", { profileId, goldStaked, error });
    return null;
  }
}

/**
 * Called before the credit; safe because it is idempotent for the day and claim_daily_gold decides whether Gold
 * moves.
 */
export async function recordDailyClaim(profileId: string, now: Date = new Date()): Promise<number> {
  const today = utcDayKey(now);
  const current = await readRow(profileId);
  const streak = streakAfterClaim(current.lastClaimDay, current.streak, today);
  if (current.lastClaimDay === today && current.streak === streak) return streak;

  const supabase = adminClient();
  if (!supabase) {
    memoryProgression.set(profileId, { ...current, streak, lastClaimDay: today });
    return streak;
  }

  const { error } = await supabase
    .from("player_progression")
    .upsert(
      { profile_id: profileId, streak, last_claim_day: today, updated_at: now.toISOString() },
      { onConflict: "profile_id" },
    );
  if (error) throw new Error(`Could not record your streak: ${error.message}`);
  return streak;
}
