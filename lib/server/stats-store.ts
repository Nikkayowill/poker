import "server-only";
import { ensureProfile } from "./profile-store";
import { adminClient } from "./supabase-admin";
import type { GameState } from "@/lib/game/types";

export interface PlayerStats {
  profileId: string;
  handsPlayed: number;
  handsWon: number;
  vpipHands: number;
  netProfit: number;
  biggestPotWon: number;
  /**
   * Gold won across every hand ever won, lifetime scope only. Unlike
   * netProfit this never nets out a loss, which is what makes it usable as
   * avatar-unlock progress: a losing streak can't make it go backwards.
   * Not tracked per-season, so this is 0 outside the "lifetime" scope.
   */
  totalChipsWon: number;
}

const emptyStats = (profileId: string): PlayerStats => ({
  profileId,
  handsPlayed: 0,
  handsWon: 0,
  vpipHands: 0,
  netProfit: 0,
  biggestPotWon: 0,
  totalChipsWon: 0,
});

// ---- memory-mode mirror --------------------------------------------------
//
// Same twin-branch shape as every other store here: a real deployment writes
// through the Supabase RPCs below, and local/dev/test runs against an
// in-process approximation so the app and its tests do not require a live
// project. globalThis, not module scope, so it survives Next.js's dev-mode
// module reloads the same way lib/server/game-store.ts's maps do.

declare global {
  var __riverRoomHandResults: Set<string> | undefined;
  var __riverRoomPlayerStats: Map<string, PlayerStats> | undefined;
}

const handResultKeys = globalThis.__riverRoomHandResults ?? new Set<string>();
globalThis.__riverRoomHandResults = handResultKeys;

const memoryPlayerStats = globalThis.__riverRoomPlayerStats ?? new Map<string, PlayerStats>();
globalThis.__riverRoomPlayerStats = memoryPlayerStats;

// ---- recording ------------------------------------------------------------

interface HandOutcome {
  profileId: string;
  won: boolean;
  amountWon: number;
  netProfit: number;
  vpip: boolean;
}

/**
 * Records every human seat's result for a hand that has just finished.
 *
 * Idempotent per (game, hand, profile) at the database layer (see the
 * record_hand_result migration), so it is safe to call from more than one
 * code path without a shared "have I already recorded this" flag here. That
 * matters because a hand can complete via either a human's own action or a
 * server-timed bot/timeout resolution, and both call sites call this.
 *
 * Deliberately best-effort: a stats failure must never surface as a failed
 * poker action. Callers wrap this in a catch that only logs.
 *
 * Returns the profile ids whose lifetime stats this call touched, so a
 * caller can check those specific profiles for newly-earned avatar unlocks
 * without rescanning every player at the table.
 */
export async function recordHandStats(state: GameState): Promise<string[]> {
  const outcomes: HandOutcome[] = [];

  for (const seat of state.seats) {
    // Only seats actually dealt into this hand, and only real players --
    // bots have no profile to credit, and holeCards is empty for anyone who
    // was not in the hand (busted before it started, or seated after).
    if (!seat.isHuman || !seat.ownerToken || seat.holeCards.length === 0) continue;
    const winner = state.winners.find((candidate) => candidate.seatId === seat.id);
    const profile = await ensureProfile(seat.ownerToken);
    outcomes.push({
      profileId: profile.id,
      won: Boolean(winner),
      amountWon: winner?.amount ?? 0,
      netProfit: (winner?.amount ?? 0) - seat.committed,
      vpip: seat.vpip,
    });
  }

  if (outcomes.length === 0) return [];

  const supabase = adminClient();
  if (!supabase) {
    for (const outcome of outcomes) {
      const key = `${state.id}:${state.handNumber}:${outcome.profileId}`;
      if (handResultKeys.has(key)) continue;
      handResultKeys.add(key);

      const current = memoryPlayerStats.get(outcome.profileId) ?? emptyStats(outcome.profileId);
      memoryPlayerStats.set(outcome.profileId, {
        ...current,
        handsPlayed: current.handsPlayed + 1,
        handsWon: current.handsWon + (outcome.won ? 1 : 0),
        vpipHands: current.vpipHands + (outcome.vpip ? 1 : 0),
        netProfit: current.netProfit + outcome.netProfit,
        biggestPotWon: Math.max(current.biggestPotWon, outcome.amountWon),
        totalChipsWon: current.totalChipsWon + outcome.amountWon,
      });
    }
    return outcomes.map((outcome) => outcome.profileId);
  }

  // Each outcome writes a different profile's row, no ordering requirement
  // between them, so they run concurrently instead of one round-trip per seat.
  await Promise.all(
    outcomes.map(async (outcome) => {
      const { error } = await supabase.rpc("record_hand_result", {
        p_game_id: state.id,
        p_hand_number: state.handNumber,
        p_profile_id: outcome.profileId,
        p_won: outcome.won,
        p_amount_won: outcome.amountWon,
        p_net_profit: outcome.netProfit,
        p_vpip: outcome.vpip,
      });
      if (error) throw new Error(`Could not record hand result: ${error.message}`);
    }),
  );
  return outcomes.map((outcome) => outcome.profileId);
}

// ---- reading ---------------------------------------------------------------

function rowToPlayerStats(row: Record<string, unknown>): PlayerStats {
  return {
    profileId: String(row.profile_id),
    handsPlayed: Number(row.hands_played),
    handsWon: Number(row.hands_won),
    vpipHands: Number(row.vpip_hands ?? 0),
    netProfit: Number(row.net_profit),
    biggestPotWon: Number(row.biggest_pot_won),
    totalChipsWon: Number(row.total_chips_won),
  };
}

export async function getLifetimeStats(profileId: string): Promise<PlayerStats | null> {
  const supabase = adminClient();
  if (!supabase) return memoryPlayerStats.get(profileId) ?? null;
  const { data, error } = await supabase
    .from("player_stats")
    .select("*")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not load player stats: ${error.message}`);
  return data ? rowToPlayerStats(data) : null;
}

/**
 * Closes the active season if its 30-day window has passed and opens the
 * next one, archiving the top 10 with a permanent badge on the way. Meant to
 * be called on a schedule (see app/api/cron/rollover-season); safe to call
 * more often than that, since it is a no-op whenever nothing is due.
 */
export async function rolloverSeasonIfDue(): Promise<string | null> {
  const supabase = adminClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("rollover_season");
  if (error) throw new Error(`Could not roll over the season: ${error.message}`);
  return (data as string | null) ?? null;
}
