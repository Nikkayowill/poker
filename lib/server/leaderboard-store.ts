import "server-only";
import { recordHeadToHeadDuel, recordHeadToHeadTable } from "./head-to-head-store";
import { adminClient } from "./supabase-admin";

/**
 * Records settled two-player and table results: one row per player per game,
 * plus the head-to-head record the friends drawer shows. No page reads
 * game_leaderboard_stats today; the ranked boards come from rank-board-store.
 *
 * Both record functions never throw: a failed stat must not fail a settlement.
 */

interface LeaderboardStats {
  wins: number;
  losses: number;
  draws: number;
  currentStreak: number;
  bestStreak: number;
}

const emptyStats = (): LeaderboardStats => ({
  wins: 0, losses: 0, draws: 0, currentStreak: 0, bestStreak: 0,
});

// ---- memory-mode mirror ----------------------------------------------------
//
// Same twin-branch shape as every other store here. globalThis, not module
// scope, so it survives Next.js's dev-mode module reloads.

declare global {
  var __riverRoomLeaderboardStats: Map<string, LeaderboardStats> | undefined;
}

const memoryStats = globalThis.__riverRoomLeaderboardStats ?? new Map<string, LeaderboardStats>();
globalThis.__riverRoomLeaderboardStats = memoryStats;

function statsKey(profileId: string, gameId: string): string {
  return `${profileId}:${gameId}`;
}

/** Test-only: production has no reader of these rows. */
export function __leaderboardStatsForTest(profileId: string, gameId: string): LeaderboardStats | null {
  return memoryStats.get(statsKey(profileId, gameId)) ?? null;
}

export function __resetLeaderboardMemory(): void {
  memoryStats.clear();
}

function applyMemory(
  profileId: string,
  gameId: string,
  outcome: { win: boolean; loss: boolean; draw: boolean },
): void {
  const key = statsKey(profileId, gameId);
  const current = memoryStats.get(key) ?? emptyStats();
  const nextStreak = outcome.win
    ? Math.max(current.currentStreak, 0) + 1
    : outcome.loss
      ? Math.min(current.currentStreak, 0) - 1
      : outcome.draw
        ? 0
        : current.currentStreak;
  memoryStats.set(key, {
    wins: current.wins + (outcome.win ? 1 : 0),
    losses: current.losses + (outcome.loss ? 1 : 0),
    draws: current.draws + (outcome.draw ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: outcome.win ? Math.max(current.bestStreak, nextStreak) : current.bestStreak,
  });
}

async function applyResult(
  profileId: string,
  gameId: string,
  outcome: { win: boolean; loss: boolean; draw: boolean },
): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    applyMemory(profileId, gameId, outcome);
    return;
  }
  // p_metric_delta/p_metric_count_delta are omitted, not passed as 0: the RPC
  // defaults both, and nothing ranks on a raw metric any more.
  const { error } = await supabase.rpc("apply_leaderboard_result", {
    p_profile_id: profileId,
    p_game_id: gameId,
    p_win: outcome.win,
    p_loss: outcome.loss,
    p_draw: outcome.draw,
  });
  if (error) throw new Error(`Could not record ${gameId} leaderboard result: ${error.message}`);
}

// ---- writes -----------------------------------------------------------

/** A 2-player duel's result, on both the world board and the two players' head-to-head record. `winnerSeat` null is a draw: both players get one. Never throws. */
export async function recordDuelResult(
  gameId: string,
  players: [string, string],
  winnerSeat: 0 | 1 | null,
): Promise<void> {
  try {
    if (winnerSeat === null) {
      // No early return here: a draw still has to reach the head-to-head
      // write below, which is the whole reason this branch is an if/else
      // rather than a guard clause.
      await Promise.all([
        applyResult(players[0], gameId, { win: false, loss: false, draw: true }),
        applyResult(players[1], gameId, { win: false, loss: false, draw: true }),
      ]);
    } else {
      const winnerId = players[winnerSeat];
      const loserId = players[winnerSeat === 0 ? 1 : 0];
      await Promise.all([
        applyResult(winnerId, gameId, { win: true, loss: false, draw: false }),
        applyResult(loserId, gameId, { win: false, loss: true, draw: false }),
      ]);
    }
  } catch (error) {
    console.error("leaderboard.record_duel_result_failed", { gameId, players, winnerSeat, error });
  }
  // Outside the try: this one keeps its own contract of never throwing, and
  // a world-board failure above must not swallow the friends board's copy
  // of the same result.
  await recordHeadToHeadDuel(gameId, players, winnerSeat);
}

/** An N-player table's result (cribbage): the winner gets a win, everyone else a loss, and the winner takes a head-to-head win off each of them. Never throws. */
export async function recordMultiWayResult(
  gameId: string,
  participantIds: string[],
  winnerId: string,
): Promise<void> {
  try {
    await Promise.all(
      participantIds.map((profileId) =>
        applyResult(profileId, gameId, {
          win: profileId === winnerId,
          loss: profileId !== winnerId,
          draw: false,
        }),
      ),
    );
  } catch (error) {
    console.error("leaderboard.record_multi_way_result_failed", { gameId, participantIds, winnerId, error });
  }
  await recordHeadToHeadTable(gameId, participantIds, winnerId);
}
