import "server-only";
import {
  SEAT_COUNT,
  advanceTimedTurn,
  archiveTable,
  dealNextHandIfDue,
  normalizeGameState,
  type ReleasedSeat,
} from "@/lib/game/engine";
import type { GameState, PlayerAction } from "@/lib/game/types";
import { TIER_CONFIG, type StakesTier } from "@/lib/game/tiers";
import { adminClient } from "./supabase-admin";
import { onHandCompleted } from "./hand-completion";
import { creditGold, creditGoldByProfileLedgered } from "./profile-store";
import {
  cancelStaleSitAndGoTable,
  getSitAndGoSeats,
  getSitAndGoTablesByGameIds,
  getStaleActiveSitAndGoTables,
  type StoredSitAndGoTable,
} from "./sit-and-go-store";
import {
  cancelStaleHeadsUpTable,
  getHeadsUpSeats,
  getHeadsUpTableByGameId,
  getStaleActiveHeadsUpTables,
} from "./heads-up-store";

declare global {
  var __riverRoomGames: Map<string, GameState> | undefined;
  var __riverRoomTimedAdvances: Map<string, Promise<GameState>> | undefined;
}

const memoryGames = globalThis.__riverRoomGames ?? new Map<string, GameState>();
globalThis.__riverRoomGames = memoryGames;
const timedAdvances = globalThis.__riverRoomTimedAdvances ?? new Map<string, Promise<GameState>>();
globalThis.__riverRoomTimedAdvances = timedAdvances;

function clone(state: GameState): GameState {
  return structuredClone(state);
}

export function persistenceMode() {
  return adminClient() ? "supabase" : "memory";
}

export async function createStoredGame(state: GameState): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    memoryGames.set(state.id, clone(state));
    return;
  }

  const host = state.seats.find((seat) => seat.ownerToken === state.hostToken)!;
  const { error: sessionError } = await supabase.from("player_sessions").upsert({
    token: state.hostToken,
    display_name: host.name,
    last_seen_at: new Date().toISOString(),
  });
  if (sessionError) throw new Error(`Could not create player session: ${sessionError.message}`);

  const { error: gameError } = await supabase.from("games").insert({
    id: state.id,
    owner_token: state.hostToken,
    status: state.status,
    is_private: state.isPrivate,
    room_code: state.roomCode,
    small_blind: state.smallBlind,
    big_blind: state.bigBlind,
    current_hand_number: state.handNumber,
  });
  if (gameError) throw new Error(`Could not create table: ${gameError.message}`);

  const { error: stateError } = await supabase.from("game_state_private").insert({
    game_id: state.id,
    version: state.version,
    state,
  });
  if (stateError) throw new Error(`Could not save game state: ${stateError.message}`);

  const { data: profileRecord, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("session_token", state.hostToken)
    .maybeSingle();
  if (profileError) throw new Error(`Could not link player profile: ${profileError.message}`);

  const { error: seatsError } = await supabase.from("game_seats").insert(
    state.seats.map((seat) => ({
      id: seat.id,
      game_id: state.id,
      profile_id: seat.isHuman ? profileRecord?.id ?? null : null,
      owner_token: seat.ownerToken,
      personality: seat.personality,
      seat_number: seat.position,
      display_name: seat.name,
      initials: seat.initials,
      avatar_preset: seat.avatarPreset,
      avatar_url: seat.avatarUrl,
      accent: seat.accent,
      is_bot: !seat.isHuman,
      stack: seat.stack,
      status: seat.status,
    })),
  );
  if (seatsError) throw new Error(`Could not seat players: ${seatsError.message}`);

  await supabase.from("game_signals").insert({
    game_id: state.id,
    version: state.version,
  });
}

const MATCHMAKING_CANDIDATES = 20;

function staleTableMs(): number {
  const override = Number(process.env.RIVER_STALE_TABLE_MS);
  return Number.isFinite(override) && override > 0 ? override : 30 * 60 * 1000;
}

const STALE_SWEEP_LIMIT = 25;

/**
 * Archives tables no human can unstick (abandoned, or all bots) and pays or refunds what they hold. Nothing else
 * advances a table nobody is seated at.
 */
async function refundAbandonedSitAndGo(
  gameId: string,
  table: StoredSitAndGoTable | null | undefined,
): Promise<boolean> {
  if (!table) return false;
  if (table.status !== "active") return true;

  const cancelled = await cancelStaleSitAndGoTable(table.id, table.version);
  if (!cancelled) return true; // lost the race to a real settlement, which already paid

  // Keyed on each seat's entry-fee ledger id, so a second refund is a no-op. The fallback id must match
  // seatRefundCorrelationId in sit-and-go-service.ts.
  for (const seat of await getSitAndGoSeats(table.id)) {
    const correlationId = seat.stakeCorrelationId
      ?? `sit_and_go_seat_refund:${table.id}:${seat.playerId}:${seat.joinedAt}`;
    try {
      await creditGoldByProfileLedgered(seat.playerId, table.entryFee, correlationId, "sit_and_go_stale_refund");
    } catch (error) {
      console.error("table.stale_sit_and_go_refund_failed", { gameId, profileId: seat.playerId, correlationId, error });
    }
  }
  return true;
}

async function refundAbandonedHeadsUp(gameId: string): Promise<boolean> {
  const table = await getHeadsUpTableByGameId(gameId);
  if (!table) return false;
  if (table.status !== "active") return true;

  const cancelled = await cancelStaleHeadsUpTable(table);
  if (!cancelled) return true; // lost the race to a real settlement, which already paid

  // Same ledger keying as refundAbandonedSitAndGo. The fallback id must match
  // seatRefundCorrelationId in heads-up-service.ts.
  for (const seat of await getHeadsUpSeats(table.id)) {
    const correlationId = seat.stakeCorrelationId
      ?? `heads_up_seat_refund:${table.id}:${seat.playerId}:${seat.joinedAt}`;
    try {
      await creditGoldByProfileLedgered(seat.playerId, table.stake, correlationId, "heads_up_stale_refund");
    } catch (error) {
      console.error("table.stale_heads_up_refund_failed", { gameId, profileId: seat.playerId, correlationId, error });
    }
  }
  return true;
}

/** Null when the lookup fails; callers must read that as "someone may still be here" and not refund. */
async function recentlySeenTokens(tokens: string[], cutoffIso: string): Promise<Set<string> | null> {
  const supabase = adminClient();
  if (!supabase || tokens.length === 0) return new Set();
  const { data, error } = await supabase
    .from("player_sessions")
    .select("token")
    .in("token", tokens)
    .gt("last_seen_at", cutoffIso);
  if (error) return null;
  return new Set((data ?? []).map((row) => row.token as string));
}

async function everyHumanIsGone(state: GameState, cutoffIso: string): Promise<boolean> {
  if (!adminClient()) return state.updatedAt < cutoffIso;
  const tokens = state.seats.flatMap((seat) => (seat.ownerToken ? [seat.ownerToken] : []));
  const recent = await recentlySeenTokens(tokens, cutoffIso);
  if (!recent) return false;
  return tokens.every((token) => !recent.has(token));
}

/** Version-guarded. Null when someone else changed the table first, in which case nothing may be credited. */
async function archiveStoredGame(state: GameState): Promise<ReleasedSeat[] | null> {
  const expectedVersion = state.version;
  const cashOuts = archiveTable(state);
  if (state.version !== expectedVersion + 1) return null;

  const supabase = adminClient();
  if (!supabase) return tryWriteMemoryGame(state) ? cashOuts : null;

  const { data, error } = await supabase.rpc("try_persist_timed_game_action", {
    p_game_id: state.id,
    p_expected_version: expectedVersion,
    p_state: state,
    p_action_type: "payout",
    p_amount: null,
    p_actor_seat_id: null,
  });
  if (error) throw new Error(`Could not archive the table: ${error.message}`);
  return data === true ? cashOuts : null;
}

/** Credits each archived cash seat, only after the archive write landed. */
async function creditArchivedSeats(gameId: string, cashOuts: ReleasedSeat[]): Promise<void> {
  for (const seat of cashOuts) {
    if (seat.cashedOut <= 0) continue;
    try {
      await creditGold(seat.ownerToken, seat.cashedOut);
    } catch (error) {
      console.error("table.stale_archive_credit_failed", { gameId, seat: seat.name, amount: seat.cashedOut, error });
    }
  }
}

type TournamentVerdict =
  | { kind: "live" }
  | { kind: "decided"; state: GameState }
  | { kind: "abandoned"; state: GameState | null };

/**
 * A long match is not an abandoned one: abandoned means it ended with no winner, or every human has been gone for
 * the stale window. A named winner is settled, never refunded.
 */
async function judgeTournamentGame(gameId: string, cutoffIso: string): Promise<TournamentVerdict> {
  const state = await getStoredGame(gameId);
  if (!state) return { kind: "abandoned", state: null };
  if (state.tournament?.winnerProfileId) return { kind: "decided", state };
  if (state.status === "archived") return { kind: "abandoned", state: null };
  const funded = state.seats.filter((seat) => seat.stack > 0).length;
  if (state.status === "complete" && funded < 2) return { kind: "abandoned", state };
  return (await everyHumanIsGone(state, cutoffIso)) ? { kind: "abandoned", state } : { kind: "live" };
}

/**
 * Catches escrow rows still active long after the start: a double forfeit reads "complete" with no winner, which
 * the sweep below never sees.
 */
async function sweepUndecidedTournaments(limit: number): Promise<number> {
  const cutoffIso = new Date(Date.now() - staleTableMs()).toISOString();
  let swept = 0;

  const staleHeadsUp = await getStaleActiveHeadsUpTables(cutoffIso, limit);
  for (const table of staleHeadsUp) {
    if (!table.gameId) continue;
    const verdict = await judgeTournamentGame(table.gameId, cutoffIso);
    if (verdict.kind === "live") continue;
    if (verdict.kind === "decided") {
      const { settleHeadsUpIfFinished } = await import("./heads-up-service");
      await settleHeadsUpIfFinished(verdict.state);
      swept += 1;
      continue;
    }
    if (verdict.state && !(await archiveStoredGame(verdict.state))) continue;
    if (await refundAbandonedHeadsUp(table.gameId)) swept += 1;
  }

  const staleSitAndGo = await getStaleActiveSitAndGoTables(cutoffIso, limit);
  for (const table of staleSitAndGo) {
    if (!table.gameId) continue;
    const verdict = await judgeTournamentGame(table.gameId, cutoffIso);
    if (verdict.kind === "live") continue;
    if (verdict.kind === "decided") {
      const { settleSitAndGoIfFinished } = await import("./sit-and-go-service");
      await settleSitAndGoIfFinished(verdict.state).catch((error: unknown) => {
        console.error("sit_and_go.settle_failed", { gameId: table.gameId, error });
      });
      swept += 1;
      continue;
    }
    if (verdict.state && !(await archiveStoredGame(verdict.state))) continue;
    if (await refundAbandonedSitAndGo(table.gameId, table)) swept += 1;
  }

  return swept;
}

/**
 * A tournament refunds its escrow, a cash table credits what archiveTable reports. A tournament game with no
 * escrow row pays nobody: its stacks are starting chips, not Gold.
 */
async function archiveCandidate(
  state: GameState,
  sitAndGoTable: StoredSitAndGoTable | undefined,
): Promise<boolean> {
  const isTournament = Boolean(state.tournament);
  const cashOuts = await archiveStoredGame(state);
  if (!cashOuts) return false;
  const isSitAndGo = await refundAbandonedSitAndGo(state.id, sitAndGoTable);
  const isHeadsUp = !isSitAndGo && (await refundAbandonedHeadsUp(state.id));
  if (!isSitAndGo && !isHeadsUp && !isTournament) await creditArchivedSeats(state.id, cashOuts);
  return true;
}

export async function archiveStaleGames(limit = STALE_SWEEP_LIMIT): Promise<number> {
  const supabase = adminClient();
  const cutoffIso = new Date(Date.now() - staleTableMs()).toISOString();
  const undecidedSwept = await sweepUndecidedTournaments(limit);

  if (!supabase) {
    const candidates = [...memoryGames.values()]
      .filter((state) => state.status === "playing" && state.updatedAt < cutoffIso)
      .slice(0, limit)
      .map((state) => normalizeGameState(clone(state)));
    const sitAndGoByGameId = await getSitAndGoTablesByGameIds(candidates.map((state) => state.id));

    let archived = 0;
    for (const state of candidates) {
      if (await archiveCandidate(state, sitAndGoByGameId.get(state.id))) archived += 1;
    }
    return archived + undecidedSwept;
  }

  // updated_at only orders candidates; player_sessions decides whether anyone is really gone.
  const { data: candidates, error: candidateError } = await supabase
    .from("games")
    .select("id")
    .eq("status", "playing")
    .order("updated_at", { ascending: true })
    .limit(limit);
  if (candidateError || !candidates || candidates.length === 0) return undecidedSwept;
  const candidateIds = candidates.map((row) => row.id as string);

  const { data: seatRows, error: seatError } = await supabase
    .from("game_seats")
    .select("game_id, owner_token")
    .in("game_id", candidateIds)
    .not("owner_token", "is", null);
  if (seatError) return undecidedSwept;

  const humanTokensByGame = new Map<string, string[]>();
  for (const row of seatRows ?? []) {
    const list = humanTokensByGame.get(row.game_id as string) ?? [];
    list.push(row.owner_token as string);
    humanTokensByGame.set(row.game_id as string, list);
  }

  const allTokens = [...new Set([...humanTokensByGame.values()].flat())];
  const recentTokens = await recentlySeenTokens(allTokens, cutoffIso);
  if (!recentTokens) return undecidedSwept;

  const toArchive = candidateIds.filter((id) => {
    const humans = humanTokensByGame.get(id) ?? [];
    return humans.every((token) => !recentTokens.has(token));
  });
  if (toArchive.length === 0) return undecidedSwept;

  const { data: stateRows, error: stateError } = await supabase
    .from("game_state_private")
    .select("state")
    .in("game_id", toArchive);
  if (stateError || !stateRows) return undecidedSwept;

  const sitAndGoByGameId = await getSitAndGoTablesByGameIds(toArchive);
  let archived = 0;
  for (const row of stateRows) {
    const state = normalizeGameState(row.state as GameState);
    try {
      if (await archiveCandidate(state, sitAndGoByGameId.get(state.id))) archived += 1;
    } catch (error) {
      console.error("table.stale_archive_failed", { gameId: state.id, error });
    }
  }
  return archived + undecidedSwept;
}

/** Prefers a table that already has a live person, so two people pressing Play together meet. */
export async function findOpenPublicGame(
  tier: StakesTier,
  skip: ReadonlySet<string> = new Set(),
): Promise<string | null> {
  const config = TIER_CONFIG[tier];
  const supabase = adminClient();
  if (!supabase) {
    let best: GameState | null = null;
    let bestHasHuman = false;
    for (const state of memoryGames.values()) {
      if (state.isPrivate || state.status !== "playing" || skip.has(state.id)) continue;
      if (state.tier !== tier) continue;
      if (!state.seats.some((seat) => seat.ownerToken === null)) continue;
      const staleCutoff = new Date(Date.now() - staleTableMs()).toISOString();
      const hasHuman = state.seats.some((seat) => seat.ownerToken !== null) && state.updatedAt >= staleCutoff;
      if (!best || (hasHuman && !bestHasHuman) || (hasHuman === bestHasHuman && state.createdAt < best.createdAt)) {
        best = state;
        bestHasHuman = hasHuman;
      }
    }
    return best?.id ?? null;
  }

  try {
    await archiveStaleGames();
  } catch (error) {
    console.error("table.stale_sweep_failed", { error });
  }

  const { data, error } = await supabase
    .from("game_seats")
    .select("game_id, games!inner(created_at, is_private, status, small_blind, big_blind)")
    .is("owner_token", null)
    .eq("is_bot", true)
    .eq("games.is_private", false)
    .eq("games.status", "playing")
    .eq("games.small_blind", config.smallBlind)
    .eq("games.big_blind", config.bigBlind)
    .order("created_at", { referencedTable: "games", ascending: true })
    // Rows, not tables: each open seat is its own row, so the limit must allow several per candidate.
    .limit(MATCHMAKING_CANDIDATES * SEAT_COUNT);
  if (error) throw new Error(`Could not search for an open table: ${error.message}`);
  const candidates = (data ?? []).filter((row) => !skip.has(row.game_id));
  if (candidates.length === 0) return null;

  const candidateIds: string[] = [];
  for (const row of candidates) {
    if (!candidateIds.includes(row.game_id)) candidateIds.push(row.game_id);
    if (candidateIds.length === MATCHMAKING_CANDIDATES) break;
  }

  const { data: occupied, error: occupiedError } = await supabase
    .from("game_seats")
    .select("game_id, owner_token")
    .in("game_id", candidateIds)
    .not("owner_token", "is", null);
  if (occupiedError) return candidateIds[0];
  const occupiedRows = occupied ?? [];

  // An owner only counts if their session was seen recently. A failed lookup falls back to counting every owner.
  const ownerTokens = [...new Set(occupiedRows.map((row) => row.owner_token as string))];
  let recentTokens: Set<string> | null = null;
  if (ownerTokens.length > 0) {
    const staleCutoff = new Date(Date.now() - staleTableMs()).toISOString();
    const { data: sessions, error: sessionError } = await supabase
      .from("player_sessions")
      .select("token")
      .in("token", ownerTokens)
      .gt("last_seen_at", staleCutoff);
    if (!sessionError) recentTokens = new Set((sessions ?? []).map((row) => row.token as string));
  }

  const populated = new Set(
    occupiedRows
      .filter((row) => (recentTokens ? recentTokens.has(row.owner_token as string) : true))
      .map((row) => row.game_id),
  );
  return candidateIds.find((id) => populated.has(id)) ?? candidateIds[0];
}

export async function countActiveGames(): Promise<{ publicTables: number; privateTables: number }> {
  const supabase = adminClient();
  if (!supabase) {
    let publicTables = 0;
    let privateTables = 0;
    for (const state of memoryGames.values()) {
      if (state.status !== "playing") continue;
      if (state.isPrivate) privateTables += 1;
      else publicTables += 1;
    }
    return { publicTables, privateTables };
  }
  const [publicResult, privateResult] = await Promise.all([
    supabase
      .from("games")
      .select("id", { count: "exact", head: true })
      .eq("is_private", false)
      .in("status", ["waiting", "playing"]),
    supabase
      .from("games")
      .select("id", { count: "exact", head: true })
      .eq("is_private", true)
      .in("status", ["waiting", "playing"]),
  ]);
  if (publicResult.error) throw new Error(`Could not count public tables: ${publicResult.error.message}`);
  if (privateResult.error) throw new Error(`Could not count private tables: ${privateResult.error.message}`);
  return {
    publicTables: publicResult.count ?? 0,
    privateTables: privateResult.count ?? 0,
  };
}

const GAME_ACTIONS_RETENTION_DAYS = 30;
const GAME_ACTIONS_PRUNE_BATCH = 5000;
const GAME_ACTIONS_PRUNE_MAX_BATCHES = 20;

export async function pruneGameActions(): Promise<{ deleted: number; batches: number }> {
  const supabase = adminClient();
  if (!supabase) return { deleted: 0, batches: 0 };

  let deleted = 0;
  let batches = 0;
  for (; batches < GAME_ACTIONS_PRUNE_MAX_BATCHES; batches += 1) {
    const { data, error } = await supabase.rpc("prune_game_actions", {
      p_older_than_days: GAME_ACTIONS_RETENTION_DAYS,
      p_batch_limit: GAME_ACTIONS_PRUNE_BATCH,
    });
    if (error) throw new Error(`Could not prune game_actions: ${error.message}`);
    const batchDeleted = (data as number | null) ?? 0;
    deleted += batchDeleted;
    if (batchDeleted < GAME_ACTIONS_PRUNE_BATCH) {
      batches += 1;
      break;
    }
  }
  return { deleted, batches };
}

export async function findGameByRoomCode(code: string): Promise<string | null> {
  const supabase = adminClient();
  if (!supabase) {
    for (const state of memoryGames.values()) {
      if (state.roomCode === code) return state.id;
    }
    return null;
  }
  const { data, error } = await supabase.from("games").select("id").eq("room_code", code).maybeSingle();
  if (error) throw new Error(`Could not look up that room code: ${error.message}`);
  return data?.id ?? null;
}

export async function loadGameWithTimeouts(id: string): Promise<GameState | null> {
  const state = await getStoredGame(id);
  if (!state) return null;
  return advanceStoredGameWithTimeouts(state);
}

/** A lost race is not an error here: several seated browsers wake at the same deadline. */
export async function advanceStoredGameWithTimeouts(state: GameState): Promise<GameState> {
  const key = `${state.id}:${state.version}`;
  const existing = timedAdvances.get(key);
  if (existing) return existing;

  const work = resolveTimedAdvance(state);
  timedAdvances.set(key, work);
  try {
    return await work;
  } finally {
    if (timedAdvances.get(key) === work) timedAdvances.delete(key);
  }
}

/** A bound, not a target. */
const MAX_ADVANCE_STEPS = 12;

async function resolveTimedAdvance(state: GameState): Promise<GameState> {
  let current = state;

  const opening = dealNextHandIfDue(current);
  if (opening.dealt) {
    const persisted = await persistTimedTurn(opening.state, null, { type: "next-hand" });
    if (!persisted) {
      logAdvance(current, 0, "lost the next-hand race; adopting stored state");
      return await getStoredGame(state.id) ?? current;
    }
    current = opening.state;
    logAdvance(current, 0, "dealt the next hand");

    // Credit only after the release is stored, or a lost race pays a player who still has the seat. Awaited
    // because it is somebody's balance.
    for (const seat of opening.released) {
      try {
        await creditGold(seat.ownerToken, seat.cashedOut);
        logAdvance(current, 0, `released ${seat.name} and returned ${seat.cashedOut}`);
      } catch (error) {
        console.error("table.inactive_release_credit_failed", {
          gameId: current.id,
          player: seat.name,
          cashedOut: seat.cashedOut,
          error,
        });
      }
    }
  }

  for (let step = 0; step < MAX_ADVANCE_STEPS; step += 1) {
    // Captured before the call: advanceTimedTurn mutates its input.
    const wasPlaying = current.status === "playing";
    const advanced = advanceTimedTurn(current);
    if (!advanced.action || !advanced.actorSeatId) {
      logAdvance(current, step, "nothing due");
      return current;
    }

    const persisted = await persistTimedTurn(advanced.state, advanced.actorSeatId, advanced.action);
    if (!persisted) {
      // Another request got there first. Its state is authoritative; ours is
      // stale, so adopt theirs rather than replaying our own decision on top.
      logAdvance(current, step, "lost the optimistic write; adopting stored state");
      return await getStoredGame(state.id) ?? current;
    }

    if (wasPlaying && advanced.state.status === "complete") {
      void onHandCompleted(advanced.state).catch((error) => {
        console.error("Could not record hand stats", error);
      });
    }

    current = advanced.state;
    logAdvance(current, step, `applied ${advanced.action.type}`);

    // Never resolve a human's clock early.
    if (current.currentPlayer !== null && current.seats[current.currentPlayer]?.isHuman) {
      logAdvance(current, step, "human on turn");
      return current;
    }
  }

  logAdvance(current, MAX_ADVANCE_STEPS, "hit the step ceiling");
  return current;
}

export function logTurn(state: GameState, why: string, extra: Record<string, unknown> = {}): void {
  if (process.env.NODE_ENV === "production" || process.env.VITEST) return;
  if (process.env.RIVER_TRACE_TURNS !== "1") return;
  const seat = state.currentPlayer === null ? null : state.seats[state.currentPlayer];
  const owed = state.seats
    .filter((s) => s.status === "active" && s.stack > 0 && !(s.acted && s.streetBet === state.currentBet))
    .map((s) => s.name);
  console.info(
    "[turn]",
    JSON.stringify({
      game: state.id.slice(0, 8),
      version: state.version,
      street: state.street,
      currentSeat: state.currentPlayer,
      acting: seat ? `${seat.name}${seat.isHuman ? " (human)" : " (bot)"}` : null,
      currentBet: state.currentBet,
      pot: state.pot,
      owedAction: owed,
      roundClosed: owed.length === 0,
      stopped: why,
      ...extra,
    }),
  );
}

function logAdvance(state: GameState, step: number, why: string): void {
  logTurn(state, why, { step });
}

export async function getStoredGame(id: string): Promise<GameState | null> {
  const supabase = adminClient();
  if (!supabase) return memoryGames.has(id) ? normalizeGameState(clone(memoryGames.get(id)!)) : null;
  const { data, error } = await supabase
    .from("game_state_private")
    .select("state, games(status)")
    .eq("game_id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the table: ${error.message}`);
  if (!data?.state) return null;
  const state = normalizeGameState(data.state as GameState);
  // Old archived tables still say "playing" in the state blob with refunded stacks intact. The games row is the
  // one that knows.
  const parent = data.games as { status?: string } | Array<{ status?: string }> | null;
  const tableStatus = Array.isArray(parent) ? parent[0]?.status : parent?.status;
  if (tableStatus === "archived") state.status = "archived";
  return state;
}

/** Memory-mode twin of the RPCs' `p_expected_version` check. */
function tryWriteMemoryGame(state: GameState): boolean {
  const current = memoryGames.get(state.id);
  if (current && current.version !== state.version - 1) return false;
  memoryGames.set(state.id, clone(state));
  return true;
}

export async function updateStoredGame(
  state: GameState,
  action: PlayerAction,
  callerToken: string,
): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    if (!tryWriteMemoryGame(state)) throw new Error("The table changed. Refresh and try again.");
    return;
  }

  const previousVersion = state.version - 1;
  const actorSeat = state.seats.find((seat) => seat.ownerToken === callerToken);
  const { error } = await supabase.rpc("persist_game_action", {
    p_game_id: state.id,
    p_expected_version: previousVersion,
    p_state: state,
    p_action_type: action.type.replaceAll("-", "_"),
    p_amount: action.type === "raise" ? action.amount : null,
    p_actor_seat_id: action.type === "next-hand" ? null : actorSeat?.id ?? null,
  });
  if (error) {
    if (error.code === "40001") throw new Error("The table changed. Refresh and try again.");
    throw new Error(`Could not update the table: ${error.message}`);
  }
}

export async function persistSeatClaim(state: GameState, seatId: string): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    if (!tryWriteMemoryGame(state)) throw new Error("The table changed. Refresh and try again.");
    return;
  }

  const previousVersion = state.version - 1;
  const { error } = await supabase.rpc("persist_game_action", {
    p_game_id: state.id,
    p_expected_version: previousVersion,
    p_state: state,
    p_action_type: "deal",
    p_amount: null,
    p_actor_seat_id: seatId,
  });
  if (error) {
    if (error.code === "40001") throw new Error("The table changed. Refresh and try again.");
    throw new Error(`Could not join the table: ${error.message}`);
  }
}

async function persistTimedTurn(
  state: GameState,
  actorSeatId: string | null,
  action: Exclude<PlayerAction, { type: "leave-seat" }>,
): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) return tryWriteMemoryGame(state);

  const previousVersion = state.version - 1;
  const { data, error } = await supabase.rpc("try_persist_timed_game_action", {
    p_game_id: state.id,
    p_expected_version: previousVersion,
    p_state: state,
    p_action_type: action.type.replaceAll("-", "_"),
    p_amount: action.type === "raise" ? action.amount : null,
    p_actor_seat_id: actorSeatId,
  });
  if (error) {
    throw new Error(`Could not update the table: ${error.message}`);
  }
  return data === true;
}
