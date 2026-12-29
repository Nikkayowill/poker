import "server-only";
import { missionSignalsForEvent, type MissionEvent } from "@/lib/missions/events";
import { utcDayKey, utcWeekKey } from "@/lib/missions/period";
import type { MissionCadence, MissionDefinition, MissionsPayload, MissionView } from "@/lib/missions/types";
import { createNotification } from "./notifications-store";
import { creditGoldByProfile } from "./profile-store";
import { adminClient } from "./supabase-admin";
import { createTtlCache } from "./ttl-cache";
import { withRetry } from "./with-retry";

// Memory-mode copy of the catalog seeded by the missions migrations; Postgres reads its own table.

const DEFAULT_DEFINITIONS: MissionDefinition[] = [
  { code: "daily_play_hands", cadence: "daily", metric: "poker_hands_played", target: 5, rewardGold: 450, dedupeDaily: false, title: "Play five poker hands", description: "Sit in and see five hands to showdown or fold.", sortOrder: 10 },
  { code: "daily_win_duels", cadence: "daily", metric: "duels_won", target: 3, rewardGold: 450, dedupeDaily: false, title: "Win three duels", description: "Win three PvP duels — any game.", sortOrder: 20 },
  { code: "daily_multiplayer", cadence: "daily", metric: "multiplayer_hands_played", target: 1, rewardGold: 450, dedupeDaily: false, title: "Play with real players", description: "Play a poker hand at a table with another real player.", sortOrder: 40 },
  { code: "weekly_win_duels", cadence: "weekly", metric: "duels_won", target: 10, rewardGold: 3000, dedupeDaily: false, title: "Win ten duels", description: "Win ten PvP duels this week.", sortOrder: 10 },
  { code: "weekly_active_days", cadence: "weekly", metric: "active_day", target: 5, rewardGold: 3600, dedupeDaily: true, title: "Show up five days", description: "Play something on five separate days this week.", sortOrder: 20 },
  { code: "weekly_cross_category", cadence: "weekly", metric: "games_played_any", target: 20, rewardGold: 4500, dedupeDaily: false, title: "Play twenty games", description: "Complete twenty games across poker, duels and brain games.", sortOrder: 30 },
  { code: "weekly_level_up", cadence: "weekly", metric: "rank_points_gained", target: 100, rewardGold: 2400, dedupeDaily: false, title: "Climb the ranks", description: "Earn 100 rank points this week.", sortOrder: 40 },
];

interface ProgressRow {
  progress: number;
  lastProgressDay: string | null;
  completedAt: string | null;
}

declare global {
  var __riverRoomMissionProgress: Map<string, ProgressRow> | undefined;
  var __riverRoomMissionGrants: Set<string> | undefined;
}

const memoryProgress = globalThis.__riverRoomMissionProgress ?? new Map<string, ProgressRow>();
globalThis.__riverRoomMissionProgress = memoryProgress;
const memoryGrants = globalThis.__riverRoomMissionGrants ?? new Set<string>();
globalThis.__riverRoomMissionGrants = memoryGrants;

export function __resetMissionMemory(): void {
  memoryProgress.clear();
  memoryGrants.clear();
}

function progressKey(profileId: string, code: string, period: string): string {
  return `${profileId}:${code}:${period}`;
}

const CATALOG_CACHE_MS = 2 * 60 * 1000;
const catalogCache = createTtlCache<MissionDefinition[]>(CATALOG_CACHE_MS);

async function loadCatalog(now: number): Promise<MissionDefinition[]> {
  const cached = catalogCache.read(now);
  if (cached) return cached;

  const supabase = adminClient();
  if (!supabase) {
    catalogCache.write(DEFAULT_DEFINITIONS, now);
    return DEFAULT_DEFINITIONS;
  }

  const { data, error } = await supabase
    .from("mission_definitions")
    .select("code, cadence, metric, target, reward_gold, dedupe_daily, title, description, sort_order, starts_at, ends_at")
    .eq("enabled", true)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(`Could not load missions: ${error.message}`);

  const nowIso = new Date(now).toISOString();
  const rows: MissionDefinition[] = (data ?? [])
    .filter((row) => (!row.starts_at || row.starts_at <= nowIso) && (!row.ends_at || row.ends_at >= nowIso))
    .map((row) => ({
      code: row.code as string,
      cadence: row.cadence as MissionCadence,
      metric: row.metric as string,
      target: Number(row.target),
      rewardGold: Number(row.reward_gold),
      dedupeDaily: Boolean(row.dedupe_daily),
      title: row.title as string,
      description: row.description as string,
      sortOrder: Number(row.sort_order),
    }));

  catalogCache.write(rows, now);
  return rows;
}

function periodStartFor(cadence: MissionCadence, now: Date): string {
  return cadence === "daily" ? utcDayKey(now) : utcWeekKey(now);
}

function periodEndFor(cadence: MissionCadence, periodStart: string): string {
  const start = new Date(`${periodStart}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() + (cadence === "daily" ? 1 : 7));
  return start.toISOString();
}

async function readProgressRows(
  profileId: string,
  codes: string[],
  period: string,
): Promise<Map<string, { progress: number; completedAt: string | null }>> {
  const result = new Map<string, { progress: number; completedAt: string | null }>();
  if (codes.length === 0) return result;

  const supabase = adminClient();
  if (!supabase) {
    for (const code of codes) {
      const row = memoryProgress.get(progressKey(profileId, code, period));
      if (row) result.set(code, { progress: row.progress, completedAt: row.completedAt });
    }
    return result;
  }

  const { data, error } = await supabase
    .from("player_mission_progress")
    .select("mission_code, progress, completed_at")
    .eq("profile_id", profileId)
    .eq("period_start", period)
    .in("mission_code", codes);
  if (error) throw new Error(`Could not load mission progress: ${error.message}`);
  for (const row of data ?? []) {
    result.set(row.mission_code as string, {
      progress: Number(row.progress),
      completedAt: row.completed_at as string | null,
    });
  }
  return result;
}

export async function getMissionsView(profileId: string, now: Date = new Date()): Promise<MissionsPayload> {
  const catalog = await loadCatalog(now.getTime());
  const dailyDefs = catalog.filter((definition) => definition.cadence === "daily");
  const weeklyDefs = catalog.filter((definition) => definition.cadence === "weekly");
  const dailyPeriod = utcDayKey(now);
  const weeklyPeriod = utcWeekKey(now);

  const [dailyRows, weeklyRows] = await Promise.all([
    readProgressRows(profileId, dailyDefs.map((definition) => definition.code), dailyPeriod),
    readProgressRows(profileId, weeklyDefs.map((definition) => definition.code), weeklyPeriod),
  ]);

  const toView = (
    definition: MissionDefinition,
    period: string,
    rows: Map<string, { progress: number; completedAt: string | null }>,
  ): MissionView => {
    const row = rows.get(definition.code) ?? { progress: 0, completedAt: null };
    return {
      code: definition.code,
      cadence: definition.cadence,
      title: definition.title,
      description: definition.description,
      progress: row.progress,
      target: definition.target,
      rewardGold: definition.rewardGold,
      completed: row.completedAt !== null,
      periodEnd: periodEndFor(definition.cadence, period),
    };
  };

  return {
    daily: dailyDefs.map((definition) => toView(definition, dailyPeriod, dailyRows)),
    weekly: weeklyDefs.map((definition) => toView(definition, weeklyPeriod, weeklyRows)),
  };
}

async function applyOne(
  profileId: string,
  definition: MissionDefinition,
  delta: number,
  now: Date,
): Promise<{ newlyCompleted: boolean }> {
  const period = periodStartFor(definition.cadence, now);
  const eventDay = utcDayKey(now);

  const supabase = adminClient();
  if (!supabase) {
    const key = progressKey(profileId, definition.code, period);
    const current = memoryProgress.get(key) ?? { progress: 0, lastProgressDay: null, completedAt: null };
    if (current.completedAt) return { newlyCompleted: false };
    if (definition.dedupeDaily && current.lastProgressDay === eventDay) return { newlyCompleted: false };
    const next = Math.min(definition.target, current.progress + delta);
    const completed = next >= definition.target;
    memoryProgress.set(key, {
      progress: next,
      lastProgressDay: definition.dedupeDaily ? eventDay : current.lastProgressDay,
      completedAt: completed ? now.toISOString() : current.completedAt,
    });
    return { newlyCompleted: completed };
  }

  const { data, error } = await supabase
    .rpc("apply_mission_progress", {
      p_profile_id: profileId,
      p_mission_code: definition.code,
      p_period_start: period,
      p_delta: delta,
      p_event_day: eventDay,
    })
    // maybeSingle: the RPC returns no row when the mission is unknown, disabled or outside its window.
    .maybeSingle();
  if (error) throw new Error(`Could not update mission progress: ${error.message}`);
  const result = data as { newly_completed: boolean } | null;
  return { newlyCompleted: Boolean(result?.newly_completed) };
}

async function grantOne(profileId: string, definition: MissionDefinition, now: Date): Promise<void> {
  const period = periodStartFor(definition.cadence, now);

  const supabase = adminClient();
  if (!supabase) {
    const key = `mission:${definition.code}:${profileId}:${period}`;
    if (memoryGrants.has(key)) return;
    // Mark granted only after the credit succeeds, or a failed credit loses the reward for good.
    await creditGoldByProfile(profileId, definition.rewardGold);
    memoryGrants.add(key);
  } else {
    // A mission completes once, so nothing asks for this reward again. The RPC pays once per period however often
    // it is called.
    await withRetry(async () => {
      const { error } = await supabase.rpc("grant_mission_reward", {
        p_profile_id: profileId,
        p_mission_code: definition.code,
        p_period_start: period,
        p_gold_amount: definition.rewardGold,
      });
      if (error) throw new Error(`Could not grant mission reward: ${error.message}`);
    });
  }

  await createNotification(profileId, "mission_completed", {
    code: definition.code,
    title: definition.title,
    rewardGold: definition.rewardGold,
  }, now);
}

/** Never throws: a mission bug must not fail the play that triggered it. */
export async function applyMissionEvent(
  profileId: string,
  event: MissionEvent,
  now: Date = new Date(),
): Promise<void> {
  try {
    const signals = missionSignalsForEvent(event);
    if (signals.length === 0) return;

    const catalog = await loadCatalog(now.getTime());
    await Promise.all(
      signals.flatMap((signal) =>
        catalog
          .filter((definition) => definition.metric === signal.metric)
          .map(async (definition) => {
            const result = await applyOne(profileId, definition, signal.delta, now);
            if (result.newlyCompleted) await grantOne(profileId, definition, now);
          }),
      ),
    );
  } catch (error) {
    console.error("missions.apply_event_failed", { profileId, event, error });
  }
}
