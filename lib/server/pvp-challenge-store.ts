import "server-only";
import { adminClient } from "./supabase-admin";

/**
 * Open duel challenges. An `open` row means the challenger has been debited and not paid back, so every settle is
 * a status-guarded write that can return a row only once.
 */

const DUEL_CHALLENGE_TTL_MS = 10 * 60 * 1000;

const CHALLENGE_PAGE_SIZE = 25;

const UNIQUE_VIOLATION = "23505";

type PvpChallengeStatus = "open" | "accepted" | "cancelled" | "expired";

export interface StoredPvpChallenge {
  id: string;
  game: string;
  challengerId: string;
  /** Null means open to anyone: the matchmaking queue. */
  opponentId: string | null;
  tier: string;
  /** What the challenger has already been debited. A refund pays back exactly this. */
  stake: number;
  status: PvpChallengeStatus;
  matchId: string | null;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
}

export class OpenChallengeExists extends Error {
  constructor(game: string) {
    super(`You already have an open ${game} challenge.`);
    this.name = "OpenChallengeExists";
  }
}

declare global {
  var __riverRoomPvpChallenges: Map<string, StoredPvpChallenge> | undefined;
}

const memoryChallenges =
  globalThis.__riverRoomPvpChallenges ?? new Map<string, StoredPvpChallenge>();
globalThis.__riverRoomPvpChallenges = memoryChallenges;

/** Test seam only: the memory branch is process-global. */
export function __resetPvpChallengesForTest(): void {
  memoryChallenges.clear();
}

const CHALLENGE_COLUMNS =
  "id, game, challenger_id, opponent_id, tier, stake, status, match_id, created_at, expires_at, responded_at";

interface ChallengeRow {
  id: string;
  game: string;
  challenger_id: string;
  opponent_id: string | null;
  tier: string;
  stake: number | string;
  status: string;
  match_id: string | null;
  created_at: string;
  expires_at: string;
  responded_at: string | null;
}

function fromRow(row: ChallengeRow): StoredPvpChallenge {
  return {
    id: String(row.id),
    game: String(row.game),
    challengerId: String(row.challenger_id),
    opponentId: row.opponent_id ? String(row.opponent_id) : null,
    tier: String(row.tier),
    stake: Number(row.stake),
    status: String(row.status) as PvpChallengeStatus,
    matchId: row.match_id ? String(row.match_id) : null,
    createdAt: String(row.created_at),
    expiresAt: String(row.expires_at),
    respondedAt: row.responded_at ? String(row.responded_at) : null,
  };
}

function challengeExpiry(from: Date = new Date()): string {
  return new Date(from.getTime() + DUEL_CHALLENGE_TTL_MS).toISOString();
}

/**
 * Returns the rows because each holds escrow the caller must refund. The status guard returns a row to one caller
 * only.
 */
export async function expireStaleChallenges(now: Date = new Date()): Promise<StoredPvpChallenge[]> {
  const stamp = now.toISOString();
  const supabase = adminClient();

  if (!supabase) {
    const swept: StoredPvpChallenge[] = [];
    for (const challenge of memoryChallenges.values()) {
      if (challenge.status !== "open" || challenge.expiresAt > stamp) continue;
      challenge.status = "expired";
      challenge.respondedAt = stamp;
      swept.push({ ...challenge });
    }
    return swept;
  }

  const { data, error } = await supabase
    .from("pvp_challenges")
    .update({ status: "expired", responded_at: stamp })
    .eq("status", "open")
    .lte("expires_at", stamp)
    .select(CHALLENGE_COLUMNS);
  if (error) throw new Error(`Could not expire stale challenges: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as ChallengeRow));
}

/**
 * Throws OpenChallengeExists from the unique index: two concurrent creates both pass a read-first check. Sweep
 * lapsed rows first.
 */
export async function createChallenge(input: {
  id: string;
  game: string;
  challengerId: string;
  opponentId: string | null;
  tier: string;
  stake: number;
}): Promise<StoredPvpChallenge> {
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = challengeExpiry(now);
  const supabase = adminClient();

  if (!supabase) {
    const live = [...memoryChallenges.values()].some(
      (challenge) =>
        challenge.status === "open"
        && challenge.game === input.game
        && challenge.challengerId === input.challengerId,
    );
    if (live) throw new OpenChallengeExists(input.game);
    const challenge: StoredPvpChallenge = {
      id: input.id,
      game: input.game,
      challengerId: input.challengerId,
      opponentId: input.opponentId,
      tier: input.tier,
      stake: input.stake,
      status: "open",
      matchId: null,
      createdAt,
      expiresAt,
      respondedAt: null,
    };
    memoryChallenges.set(challenge.id, { ...challenge });
    return { ...challenge };
  }

  const { data, error } = await supabase
    .from("pvp_challenges")
    .insert({
      id: input.id,
      game: input.game,
      challenger_id: input.challengerId,
      opponent_id: input.opponentId,
      tier: input.tier,
      stake: input.stake,
      status: "open",
      expires_at: expiresAt,
    })
    .select(CHALLENGE_COLUMNS)
    .single();
  if (error) {
    if (error.code === UNIQUE_VIOLATION) throw new OpenChallengeExists(input.game);
    throw new Error(`Could not open that challenge: ${error.message}`);
  }
  return fromRow(data as ChallengeRow);
}

export async function getChallengeById(id: string): Promise<StoredPvpChallenge | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = memoryChallenges.get(id);
    return found ? { ...found } : null;
  }
  const { data, error } = await supabase.from("pvp_challenges").select(CHALLENGE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load that challenge: ${error.message}`);
  return data ? fromRow(data as ChallengeRow) : null;
}

export async function listOpenChallenges(
  profileId: string,
  game: string,
): Promise<StoredPvpChallenge[]> {
  const nowIso = new Date().toISOString();
  const supabase = adminClient();

  if (!supabase) {
    return [...memoryChallenges.values()]
      .filter(
        (challenge) =>
          challenge.status === "open"
          && challenge.game === game
          && challenge.expiresAt > nowIso
          && (challenge.opponentId === null
            || challenge.opponentId === profileId
            || challenge.challengerId === profileId),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, CHALLENGE_PAGE_SIZE)
      .map((challenge) => ({ ...challenge }));
  }

  const { data, error } = await supabase
    .from("pvp_challenges")
    .select(CHALLENGE_COLUMNS)
    .eq("game", game)
    .eq("status", "open")
    .gt("expires_at", nowIso)
    .or(`opponent_id.is.null,opponent_id.eq.${profileId},challenger_id.eq.${profileId}`)
    .order("created_at", { ascending: false })
    .limit(CHALLENGE_PAGE_SIZE);
  if (error) throw new Error(`Could not load challenges: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as ChallengeRow));
}

/** Null on a lost race. The status predicate is what stops two acceptors both being debited for one stake. */
export async function claimChallenge(
  challengeId: string,
  acceptorId: string,
): Promise<StoredPvpChallenge | null> {
  const now = new Date();
  const stamp = now.toISOString();
  const supabase = adminClient();

  if (!supabase) {
    const challenge = memoryChallenges.get(challengeId);
    if (
      !challenge
      || challenge.status !== "open"
      || challenge.expiresAt <= stamp
      || challenge.challengerId === acceptorId
      || (challenge.opponentId !== null && challenge.opponentId !== acceptorId)
    ) {
      return null;
    }
    challenge.status = "accepted";
    challenge.respondedAt = stamp;
    return { ...challenge };
  }

  // Every condition is a predicate on the UPDATE, so the claim cannot be raced.
  const { data, error } = await supabase
    .from("pvp_challenges")
    .update({ status: "accepted", responded_at: stamp })
    .eq("id", challengeId)
    .eq("status", "open")
    .gt("expires_at", stamp)
    .neq("challenger_id", acceptorId)
    .or(`opponent_id.is.null,opponent_id.eq.${acceptorId}`)
    .select(CHALLENGE_COLUMNS);
  if (error) throw new Error(`Could not accept that challenge: ${error.message}`);

  const row = (data ?? [])[0];
  return row ? fromRow(row as ChallengeRow) : null;
}

export async function attachMatchToChallenge(
  challengeId: string,
  matchId: string,
): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    const challenge = memoryChallenges.get(challengeId);
    if (challenge) challenge.matchId = matchId;
    return;
  }

  const { error } = await supabase
    .from("pvp_challenges")
    .update({ match_id: matchId })
    .eq("id", challengeId)
    .eq("status", "accepted");
  if (error) throw new Error(`Could not link that match: ${error.message}`);
}

/** Returns the row at most once. Null must never be refunded, or a double-tapped Cancel is free Gold. */
export async function releaseChallenge(
  challengeId: string,
  challengerId: string | null,
  reason: "cancelled" | "expired",
): Promise<StoredPvpChallenge | null> {
  const stamp = new Date().toISOString();
  const supabase = adminClient();

  if (!supabase) {
    const challenge = memoryChallenges.get(challengeId);
    if (!challenge || challenge.status !== "open") return null;
    if (challengerId !== null && challenge.challengerId !== challengerId) return null;
    challenge.status = reason;
    challenge.respondedAt = stamp;
    return { ...challenge };
  }

  let query = supabase
    .from("pvp_challenges")
    .update({ status: reason, responded_at: stamp })
    .eq("id", challengeId)
    .eq("status", "open");
  // Null when the service is unwinding its own failed accept. A player's cancel always names them, so nobody can
  // withdraw another's escrow.
  if (challengerId !== null) query = query.eq("challenger_id", challengerId);

  const { data, error } = await query.select(CHALLENGE_COLUMNS);
  if (error) throw new Error(`Could not cancel that challenge: ${error.message}`);

  const row = (data ?? [])[0];
  return row ? fromRow(row as ChallengeRow) : null;
}

/**
 * Reopens a claim whose accept failed. Guarded on a null match_id, so a challenge that became a match can never
 * reopen.
 */
export async function reopenClaimedChallenge(challengeId: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const challenge = memoryChallenges.get(challengeId);
    if (!challenge || challenge.status !== "accepted" || challenge.matchId !== null) return false;
    const clash = [...memoryChallenges.values()].some(
      (other) =>
        other.id !== challenge.id
        && other.status === "open"
        && other.game === challenge.game
        && other.challengerId === challenge.challengerId,
    );
    if (clash) throw new Error(`Could not reopen that challenge: ${UNIQUE_VIOLATION}`);
    challenge.status = "open";
    challenge.respondedAt = null;
    return true;
  }

  const { data, error } = await supabase
    .from("pvp_challenges")
    .update({ status: "open", responded_at: null })
    .eq("id", challengeId)
    .eq("status", "accepted")
    .is("match_id", null)
    .select("id");
  if (error) throw new Error(`Could not reopen that challenge: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Ends a claim that never became a match so the challenger can be refunded. Returns the row at most once. */
export async function cancelClaimedChallenge(challengeId: string): Promise<StoredPvpChallenge | null> {
  const stamp = new Date().toISOString();
  const supabase = adminClient();

  if (!supabase) {
    const challenge = memoryChallenges.get(challengeId);
    if (!challenge || challenge.status !== "accepted" || challenge.matchId !== null) return null;
    challenge.status = "cancelled";
    challenge.respondedAt = stamp;
    return { ...challenge };
  }

  const { data, error } = await supabase
    .from("pvp_challenges")
    .update({ status: "cancelled", responded_at: stamp })
    .eq("id", challengeId)
    .eq("status", "accepted")
    .is("match_id", null)
    .select(CHALLENGE_COLUMNS);
  if (error) throw new Error(`Could not cancel that challenge: ${error.message}`);

  const row = (data ?? [])[0];
  return row ? fromRow(row as ChallengeRow) : null;
}

const STRANDED_PAGE_SIZE = 100;

/** A read only; the sweep decides per row whether to link the match or cancel and refund. */
export async function listStrandedClaims(cutoff: Date): Promise<StoredPvpChallenge[]> {
  const stamp = cutoff.toISOString();
  const supabase = adminClient();

  if (!supabase) {
    return [...memoryChallenges.values()]
      .filter(
        (challenge) =>
          challenge.status === "accepted"
          && challenge.matchId === null
          && challenge.respondedAt !== null
          && challenge.respondedAt <= stamp,
      )
      .slice(0, STRANDED_PAGE_SIZE)
      .map((challenge) => ({ ...challenge }));
  }

  const { data, error } = await supabase
    .from("pvp_challenges")
    .select(CHALLENGE_COLUMNS)
    .eq("status", "accepted")
    .is("match_id", null)
    .lte("responded_at", stamp)
    .order("responded_at", { ascending: true })
    .limit(STRANDED_PAGE_SIZE);
  if (error) throw new Error(`Could not load stranded challenges: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as ChallengeRow));
}
