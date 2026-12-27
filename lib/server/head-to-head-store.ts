import "server-only";
import { HEAD_TO_HEAD_GAMES } from "@/lib/leaderboard/contract";
import { adminClient } from "./supabase-admin";

export interface HeadToHeadRecord {
  wins: number;
  losses: number;
  draws: number;
  currentStreak: number;
  bestStreak: number;
}

type Outcome = "win" | "loss" | "draw";

const emptyRecord = (): HeadToHeadRecord => ({
  wins: 0, losses: 0, draws: 0, currentStreak: 0, bestStreak: 0,
});

function inverse(outcome: Outcome): Outcome {
  return outcome === "win" ? "loss" : outcome === "loss" ? "win" : "draw";
}

declare global {
  var __riverRoomHeadToHead: Map<string, HeadToHeadRecord> | undefined;
  var __riverRoomHeadToHeadRecency: Map<string, number> | undefined;
}

const memoryRecords = globalThis.__riverRoomHeadToHead ?? new Map<string, HeadToHeadRecord>();
globalThis.__riverRoomHeadToHead = memoryRecords;

const memoryRecency = globalThis.__riverRoomHeadToHeadRecency ?? new Map<string, number>();
globalThis.__riverRoomHeadToHeadRecency = memoryRecency;

function recordKey(profileId: string, opponentId: string, gameId: string): string {
  return `${profileId}|${opponentId}|${gameId}`;
}

function recencyKey(profileId: string, opponentId: string): string {
  return `${profileId}|${opponentId}`;
}

export function __resetHeadToHeadMemory(): void {
  memoryRecords.clear();
  memoryRecency.clear();
}

function applyMemory(profileId: string, opponentId: string, gameId: string, outcome: Outcome): void {
  const key = recordKey(profileId, opponentId, gameId);
  const current = memoryRecords.get(key) ?? emptyRecord();
  const nextStreak = outcome === "win"
    ? Math.max(current.currentStreak, 0) + 1
    : outcome === "loss"
      ? Math.min(current.currentStreak, 0) - 1
      : 0;
  memoryRecords.set(key, {
    wins: current.wins + (outcome === "win" ? 1 : 0),
    losses: current.losses + (outcome === "loss" ? 1 : 0),
    draws: current.draws + (outcome === "draw" ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: outcome === "win" ? Math.max(current.bestStreak, nextStreak) : current.bestStreak,
  });
  memoryRecency.set(recencyKey(profileId, opponentId), Date.now());
}

async function applyResult(
  profileId: string,
  opponentId: string,
  gameId: string,
  outcome: Outcome,
): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    applyMemory(profileId, opponentId, gameId, outcome);
    applyMemory(opponentId, profileId, gameId, inverse(outcome));
    return;
  }
  const { error } = await supabase.rpc("apply_head_to_head_result", {
    p_profile_id: profileId,
    p_opponent_id: opponentId,
    p_game_id: gameId,
    p_outcome: outcome,
  });
  if (error) throw new Error(`Could not record the ${gameId} head-to-head result: ${error.message}`);
}

export async function recordHeadToHeadDuel(
  gameId: string,
  players: [string, string],
  winnerSeat: 0 | 1 | null,
): Promise<void> {
  if (!HEAD_TO_HEAD_GAMES.has(gameId)) return;
  if (players[0] === players[1]) return;
  try {
    await applyResult(
      players[0],
      players[1],
      gameId,
      winnerSeat === null ? "draw" : winnerSeat === 0 ? "win" : "loss",
    );
  } catch (error) {
    console.error("head_to_head.record_duel_failed", { gameId, players, winnerSeat, error });
  }
}

export async function recordHeadToHeadTable(
  gameId: string,
  participantIds: string[],
  winnerId: string,
): Promise<void> {
  if (!HEAD_TO_HEAD_GAMES.has(gameId)) return;
  const opponents = [...new Set(participantIds)].filter((id) => id !== winnerId);
  if (opponents.length === 0) return;
  try {
    await Promise.all(opponents.map((opponentId) => applyResult(winnerId, opponentId, gameId, "win")));
  } catch (error) {
    console.error("head_to_head.record_table_failed", { gameId, participantIds, winnerId, error });
  }
}

interface StoredRow {
  opponentId: string;
  gameId: string;
  record: HeadToHeadRecord;
}

async function rowsFor(profileId: string, opponentIds: string[]): Promise<StoredRow[]> {
  if (opponentIds.length === 0) return [];
  const wanted = new Set(opponentIds);

  const supabase = adminClient();
  if (!supabase) {
    const rows: StoredRow[] = [];
    for (const [key, record] of memoryRecords) {
      const [owner, opponentId, gameId] = key.split("|");
      if (owner !== profileId || !wanted.has(opponentId)) continue;
      rows.push({ opponentId, gameId, record });
    }
    return rows;
  }

  const { data, error } = await supabase
    .from("head_to_head_records")
    .select("opponent_id, game_id, wins, losses, draws, current_streak, best_streak")
    .eq("profile_id", profileId)
    .in("opponent_id", opponentIds);
  if (error) throw new Error(`Could not load your head-to-head records: ${error.message}`);
  return (data ?? []).map((row) => ({
    opponentId: String(row.opponent_id),
    gameId: String(row.game_id),
    record: {
      wins: Number(row.wins),
      losses: Number(row.losses),
      draws: Number(row.draws),
      currentStreak: Number(row.current_streak),
      bestStreak: Number(row.best_streak),
    },
  }));
}

function played(record: HeadToHeadRecord): number {
  return record.wins + record.losses + record.draws;
}

export async function listRecentOpponentIds(profileId: string, limit: number): Promise<string[]> {
  const supabase = adminClient();

  if (!supabase) {
    return [...memoryRecency]
      .filter(([key]) => key.startsWith(`${profileId}|`))
      .sort((a, b) => b[1] - a[1])
      .map(([key]) => key.slice(profileId.length + 1))
      .slice(0, limit);
  }

  const { data, error } = await supabase
    .from("head_to_head_records")
    .select("opponent_id, last_result_at")
    .eq("profile_id", profileId)
    .order("last_result_at", { ascending: false })
    .limit(Math.max(limit * 4, 20));
  if (error) throw new Error(`Could not load your recent opponents: ${error.message}`);

  const seen = new Set<string>();
  const ids: string[] = [];
  for (const row of data ?? []) {
    const opponentId = String(row.opponent_id);
    if (seen.has(opponentId)) continue;
    seen.add(opponentId);
    ids.push(opponentId);
    if (ids.length >= limit) break;
  }
  return ids;
}

export async function getHeadToHeadRecords(
  profileId: string,
  opponentIds: string[],
): Promise<Map<string, HeadToHeadRecord>> {
  const totals = new Map<string, HeadToHeadRecord>();
  for (const { opponentId, gameId, record } of await rowsFor(profileId, opponentIds)) {
    if (!HEAD_TO_HEAD_GAMES.has(gameId) || played(record) === 0) continue;
    const total = totals.get(opponentId);
    totals.set(opponentId, total ? {
      wins: total.wins + record.wins,
      losses: total.losses + record.losses,
      draws: total.draws + record.draws,
      currentStreak: 0,
      bestStreak: Math.max(total.bestStreak, record.bestStreak),
    } : { ...record });
  }
  return totals;
}
