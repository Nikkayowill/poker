import "server-only";
import { HEAD_TO_HEAD_GAMES } from "@/lib/leaderboard/contract";
import { adminClient } from "./supabase-admin";

/**
 * Your record against one specific person, per game.
 *
 * The rest of the leaderboard answers "how do I rank against everyone"; this
 * answers "how do I do against her", which is a different question and the
 * only one a friends board can be built from. See
 * supabase/migrations/20260820184900_head_to_head_records.sql for the row
 * shape and why the rows are stored mirrored (both directions), rather than
 * derived from the match history on every read.
 *
 * Poker never appears here and neither does Memory Match: a pot at a
 * six-handed table is not a result between two named players, and an
 * average-metric game has no opponent at all. Membership is decided by the
 * game's own leaderboard contract (kind === "win_loss_record"), so a future
 * duel joins this board on the same one-registry-entry terms it joins the
 * leaderboard on.
 *
 * The record* writers never throw, same contract as applyMissionEvent,
 * applyAchievementEvent and the leaderboard's own writers. A settlement that
 * moved real Gold must not be reported as failed because a stats row didn't
 * update.
 */

export interface HeadToHeadRecord {
  wins: number;
  losses: number;
  draws: number;
  /** Positive is an active win streak against this opponent, negative a losing one. */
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

// ---- memory-mode mirror ----------------------------------------------------
//
// Same twin-branch shape as leaderboard-store.ts. globalThis, not module
// scope, so it survives Next.js's dev-mode module reloads.

declare global {
  var __riverRoomHeadToHead: Map<string, HeadToHeadRecord> | undefined;
  // Separate from memoryRecords because HeadToHeadRecord carries no
  // timestamp; the real table's last_result_at exists precisely so
  // listRecentOpponentIds can order by it, and the memory mirror needs its
  // own copy of that fact to answer the same question in tests/dev.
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

/** Test-only reset. The mirror is process-global, so suites must clear it. */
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
  // Keyed on (profileId, opponentId) alone, not per game: "recently played"
  // means the pair's most recent activity across whatever games they share.
  memoryRecency.set(recencyKey(profileId, opponentId), Date.now());
}

/**
 * One result between two players, written to both their rows.
 *
 * `outcome` is from `profileId`'s side. The mirrored row is the RPC's job in
 * a real deployment (one statement, so the pair cannot half-land); the
 * memory branch writes both here for the same reason.
 */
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

// ---- writes -----------------------------------------------------------

/**
 * A 2-player duel. `winnerSeat` null is a draw.
 *
 * Called from leaderboard-store's recordDuelResult rather than from the duel
 * service directly: one settled match is one event, and giving it two
 * separate call sites is how the world board and the friends board drift
 * apart. Never throws.
 */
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

/**
 * An N-player table (cribbage): the winner beats every other seat.
 *
 * Two players who both lost get nothing against each other: neither beat
 * the other, and recording a loss on both sides would leave A holding a loss
 * against B while B holds one against A, which is the one thing the mirrored
 * rows must never say. Never throws.
 */
export async function recordHeadToHeadTable(
  gameId: string,
  participantIds: string[],
  winnerId: string,
): Promise<void> {
  if (!HEAD_TO_HEAD_GAMES.has(gameId)) return;
  const opponents = [...new Set(participantIds)].filter((id) => id !== winnerId);
  if (opponents.length === 0) return;
  try {
    // Concurrent, not one-at-a-time: each opponent is an independent pair
    // with the winner, so there is nothing for a sequential loop to order
    // correctly. This used to matter less at cribbage's 4-max (3 opponents),
    // but a Sit & Go's 6-max (5 opponents) turns this into 5 sequential RPC
    // round trips on the settlement path a poker action response is held on
    // -- see sit-and-go-service.ts's payOutSitAndGo.
    await Promise.all(opponents.map((opponentId) => applyResult(winnerId, opponentId, gameId, "win")));
  } catch (error) {
    console.error("head_to_head.record_table_failed", { gameId, participantIds, winnerId, error });
  }
}

// ---- reads --------------------------------------------------------------

interface StoredRow {
  opponentId: string;
  gameId: string;
  record: HeadToHeadRecord;
}

async function rowsFor(profileId: string, opponentIds: string[]): Promise<StoredRow[]> {
  // An empty opponent list means "nobody to look up", not "everybody":
  // return before `.in("...", [])` ever reaches Postgres.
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

/**
 * Opponent ids you've settled a duel or cribbage result against, most
 * recently played first.
 *
 * This is the raw ingredient for a "people you just played" friend
 * shortcut; see friends-store.ts's recentOpponentsFor, which is the one
 * that actually excludes friends/blocks/pending requests before showing
 * anything. This function only answers "who have I played and when";
 * filtering who that's worth surfacing to is a friends concern, not a
 * head-to-head one.
 */
export async function listRecentOpponentIds(profileId: string, limit: number): Promise<string[]> {
  const supabase = adminClient();

  if (!supabase) {
    return [...memoryRecency]
      .filter(([key]) => key.startsWith(`${profileId}|`))
      .sort((a, b) => b[1] - a[1])
      .map(([key]) => key.slice(profileId.length + 1))
      .slice(0, limit);
  }

  // A player can hold rows against the same opponent in more than one game
  // (chess AND cribbage, say), so this over-fetches and dedupes in JS rather
  // than asking PostgREST for something like GROUP BY: the number of
  // opponents behind any one profile is small enough that this is cheap,
  // and it lets last_result_at (not aggregated) drive the ordering directly.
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

/**
 * Totals across games against each opponent; an opponent never played is absent.
 * `currentStreak` is 0 once two games are in play: the order of results across
 * games is not recoverable from per-game counters.
 */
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
