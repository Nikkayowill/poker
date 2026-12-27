import "server-only";
import type { DuelSeat } from "@/lib/pvp/match-contract";
import { adminClient } from "./supabase-admin";

/**
 * Duels. The memory branch must enforce the table's constraints: one active match per player and game, and a
 * version that only advances from the one read.
 */

export type PvpMatchStatus = "active" | "settled";

export interface StoredPvpMatch<TState = unknown> {
  id: string;
  game: string;
  /** Indexed by seat: [seat 0, seat 1]. Ordered, never sorted; the seat is part of the game. */
  players: [string, string];
  tier: string;
  stake: number;
  status: PvpMatchStatus;
  /** Null on an active match means still playing; on a settled one, a draw. */
  winnerSeat: DuelSeat | null;
  version: number;
  state: TState;
  createdAt: string;
  settledAt: string | null;
}

declare global {
  var __riverRoomPvpMatches: Map<string, StoredPvpMatch> | undefined;
  var __riverRoomPvpMatchChallenges: Map<string, string> | undefined;
}

const memoryMatches = globalThis.__riverRoomPvpMatches ?? new Map<string, StoredPvpMatch>();
globalThis.__riverRoomPvpMatches = memoryMatches;

const memoryMatchChallenges = globalThis.__riverRoomPvpMatchChallenges ?? new Map<string, string>();
globalThis.__riverRoomPvpMatchChallenges = memoryMatchChallenges;

/** Test seam only: the memory branch is process-global, so suites must not leak matches into each other. */
export function __resetPvpMatchesForTest(): void {
  memoryMatches.clear();
  memoryMatchChallenges.clear();
}

export class ActivePvpMatchExists extends Error {
  constructor(game: string) {
    super(`One of you is already in a ${game} match.`);
    this.name = "ActivePvpMatchExists";
  }
}

const MATCH_COLUMNS =
  "id, game, player0_id, player1_id, tier, stake, status, winner_seat, version, state, created_at, settled_at";

interface MatchRow {
  id: string;
  game: string;
  player0_id: string;
  player1_id: string;
  tier: string;
  stake: number | string;
  status: string;
  winner_seat: number | null;
  version: number | string;
  state: unknown;
  created_at: string;
  settled_at: string | null;
}

function fromRow<TState>(row: MatchRow): StoredPvpMatch<TState> {
  return {
    id: String(row.id),
    game: String(row.game),
    players: [String(row.player0_id), String(row.player1_id)],
    tier: String(row.tier),
    stake: Number(row.stake),
    status: String(row.status) as PvpMatchStatus,
    winnerSeat: row.winner_seat === null ? null : (Number(row.winner_seat) as DuelSeat),
    version: Number(row.version),
    state: row.state as TState,
    createdAt: String(row.created_at),
    settledAt: row.settled_at ? String(row.settled_at) : null,
  };
}

function clone<TState>(match: StoredPvpMatch<TState>): StoredPvpMatch<TState> {
  return { ...match, players: [...match.players], state: structuredClone(match.state) };
}

function memoryActiveFor(profileId: string, game: string): StoredPvpMatch | undefined {
  return [...memoryMatches.values()].find(
    (match) =>
      match.status === "active"
      && match.game === game
      && (match.players[0] === profileId || match.players[1] === profileId),
  );
}

/** The caller's live match of this game, or null. What restores the board after a refresh. */
export async function getActivePvpMatch<TState>(
  profileId: string,
  game: string,
): Promise<StoredPvpMatch<TState> | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = memoryActiveFor(profileId, game);
    return found ? (clone(found) as StoredPvpMatch<TState>) : null;
  }

  const { data, error } = await supabase
    .from("pvp_matches")
    .select(MATCH_COLUMNS)
    .eq("game", game)
    .eq("status", "active")
    .or(`player0_id.eq.${profileId},player1_id.eq.${profileId}`)
    .maybeSingle();
  if (error) throw new Error(`Could not load the ${game} match: ${error.message}`);
  return data ? fromRow<TState>(data as MatchRow) : null;
}

const SETTLED_MATCH_GRACE_MS = 20_000;

function memoryRecentlySettledFor(profileId: string, game: string): StoredPvpMatch | undefined {
  const cutoff = Date.now() - SETTLED_MATCH_GRACE_MS;
  return [...memoryMatches.values()]
    .filter(
      (match) =>
        match.status === "settled"
        && match.game === game
        && match.settledAt !== null
        && Date.parse(match.settledAt) >= cutoff
        && (match.players[0] === profileId || match.players[1] === profileId),
    )
    .sort((a, b) => Date.parse(b.settledAt!) - Date.parse(a.settledAt!))[0];
}

export async function getRecentlySettledPvpMatch<TState>(
  profileId: string,
  game: string,
): Promise<StoredPvpMatch<TState> | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = memoryRecentlySettledFor(profileId, game);
    return found ? (clone(found) as StoredPvpMatch<TState>) : null;
  }

  const cutoff = new Date(Date.now() - SETTLED_MATCH_GRACE_MS).toISOString();
  const { data, error } = await supabase
    .from("pvp_matches")
    .select(MATCH_COLUMNS)
    .eq("game", game)
    .eq("status", "settled")
    .gte("settled_at", cutoff)
    .or(`player0_id.eq.${profileId},player1_id.eq.${profileId}`)
    .order("settled_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load the ${game} match: ${error.message}`);
  return data ? fromRow<TState>(data as MatchRow) : null;
}

export async function getPvpMatchById<TState>(id: string): Promise<StoredPvpMatch<TState> | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = memoryMatches.get(id);
    return found ? (clone(found) as StoredPvpMatch<TState>) : null;
  }

  const { data, error } = await supabase
    .from("pvp_matches")
    .select(MATCH_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load that match: ${error.message}`);
  return data ? fromRow<TState>(data as MatchRow) : null;
}

/**
 * A crash after the match is written leaves its challenge unlinked; the stranded-claim sweep finds it from this
 * side.
 */
export async function getPvpMatchByChallengeId<TState>(
  challengeId: string,
): Promise<StoredPvpMatch<TState> | null> {
  const supabase = adminClient();
  if (!supabase) {
    const matchId = memoryMatchChallenges.get(challengeId);
    const found = matchId ? memoryMatches.get(matchId) : undefined;
    return found ? (clone(found) as StoredPvpMatch<TState>) : null;
  }

  const { data, error } = await supabase
    .from("pvp_matches")
    .select(MATCH_COLUMNS)
    .eq("challenge_id", challengeId)
    .maybeSingle();
  if (error) throw new Error(`Could not load that match: ${error.message}`);
  return data ? fromRow<TState>(data as MatchRow) : null;
}

/**
 * Throws ActivePvpMatchExists from the unique indexes: concurrent accepts both pass a read-first check after both
 * have paid.
 */
export async function createPvpMatch<TState>(input: {
  id: string;
  challengeId: string;
  game: string;
  players: [string, string];
  tier: string;
  stake: number;
  state: TState;
}): Promise<StoredPvpMatch<TState>> {
  const supabase = adminClient();
  const now = new Date().toISOString();

  if (!supabase) {
    for (const player of input.players) {
      if (memoryActiveFor(player, input.game)) throw new ActivePvpMatchExists(input.game);
    }
    if (memoryMatchChallenges.has(input.challengeId)) throw new ActivePvpMatchExists(input.game);
    const match: StoredPvpMatch<TState> = {
      id: input.id,
      game: input.game,
      players: input.players,
      tier: input.tier,
      stake: input.stake,
      status: "active",
      winnerSeat: null,
      version: 1,
      state: input.state,
      createdAt: now,
      settledAt: null,
    };
    memoryMatches.set(match.id, clone(match) as StoredPvpMatch);
    memoryMatchChallenges.set(input.challengeId, match.id);
    return clone(match);
  }

  const { data, error } = await supabase
    .from("pvp_matches")
    .insert({
      id: input.id,
      challenge_id: input.challengeId,
      game: input.game,
      player0_id: input.players[0],
      player1_id: input.players[1],
      tier: input.tier,
      stake: input.stake,
      status: "active",
      version: 1,
      state: input.state,
    })
    .select(MATCH_COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505") throw new ActivePvpMatchExists(input.game);
    throw new Error(`Could not open the ${input.game} match: ${error.message}`);
  }
  return fromRow<TState>(data as MatchRow);
}

/** Null on a lost race, and null must never be paid: this guard is why a pot is credited once. */
export async function advancePvpMatch<TState>(
  current: StoredPvpMatch<TState>,
  next: TState,
  settle: { winnerSeat: DuelSeat | null } | null,
): Promise<StoredPvpMatch<TState> | null> {
  const supabase = adminClient();
  const version = current.version + 1;
  const now = new Date().toISOString();
  const status: PvpMatchStatus = settle ? "settled" : "active";

  if (!supabase) {
    const stored = memoryMatches.get(current.id);
    // The same three conditions the WHERE clause below tests, in order: the
    // row exists, it is still live, and it is at the version acted on.
    if (!stored || stored.status !== "active" || stored.version !== current.version) return null;
    const updated: StoredPvpMatch<TState> = {
      ...(stored as StoredPvpMatch<TState>),
      version,
      status,
      state: next,
      winnerSeat: settle ? settle.winnerSeat : null,
      settledAt: settle ? now : null,
    };
    memoryMatches.set(current.id, clone(updated) as StoredPvpMatch);
    return clone(updated);
  }

  const { data, error } = await supabase
    .from("pvp_matches")
    .update({
      version,
      status,
      state: next,
      winner_seat: settle ? settle.winnerSeat : null,
      settled_at: settle ? now : null,
      updated_at: now,
    })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "active")
    .select(MATCH_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not save that match: ${error.message}`);
  return data ? fromRow<TState>(data as MatchRow) : null;
}
