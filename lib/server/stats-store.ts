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

declare global {
  var __riverRoomHandResults: Set<string> | undefined;
  var __riverRoomPlayerStats: Map<string, PlayerStats> | undefined;
}

const handResultKeys = globalThis.__riverRoomHandResults ?? new Set<string>();
globalThis.__riverRoomHandResults = handResultKeys;

const memoryPlayerStats = globalThis.__riverRoomPlayerStats ?? new Map<string, PlayerStats>();
globalThis.__riverRoomPlayerStats = memoryPlayerStats;

interface HandOutcome {
  profileId: string;
  won: boolean;
  amountWon: number;
  netProfit: number;
  vpip: boolean;
}

/** Idempotent per (game, hand, profile): both hand-completion paths call this. Returns the profile ids it touched. */
export async function recordHandStats(state: GameState): Promise<string[]> {
  const outcomes: HandOutcome[] = [];

  for (const seat of state.seats) {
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

export async function rolloverSeasonIfDue(): Promise<string | null> {
  const supabase = adminClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("rollover_season");
  if (error) throw new Error(`Could not roll over the season: ${error.message}`);
  return (data as string | null) ?? null;
}
