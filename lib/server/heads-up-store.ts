import "server-only";
import { randomUUID } from "crypto";
import type { StakesTier } from "@/lib/game/tiers";
import { adminClient } from "./supabase-admin";

/**
 * Heads-up tables: the lobby and escrow around a poker game. The memory branch must enforce the same guards as the
 * migration's constraints and RPCs.
 */

export type HeadsUpTableStatus = "waiting" | "active" | "completed" | "cancelled";

export interface StoredHeadsUpTable {
  id: string;
  hostId: string;
  tier: StakesTier;
  stake: number;
  status: HeadsUpTableStatus;
  version: number;
  inviteeId: string | null;
  gameId: string | null;
  winnerId: string | null;
  createdAt: string;
  startedAt: string | null;
  settledAt: string | null;
}

export interface HeadsUpSeatRow {
  seat: 0 | 1;
  playerId: string;
  token: string;
  joinedAt: string;
  /**
   * Ledger id of the stake that paid for this seat, so a refund cannot happen twice. Null only for seats from
   * before the column existed.
   */
  stakeCorrelationId: string | null;
}

export class HeadsUpTableNotJoinable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HeadsUpTableNotJoinable";
  }
}

declare global {
  var __riverRoomHeadsUpTables: Map<string, StoredHeadsUpTable> | undefined;
  var __riverRoomHeadsUpSeats: Map<string, HeadsUpSeatRow[]> | undefined;
}

const memoryTables = globalThis.__riverRoomHeadsUpTables ?? new Map<string, StoredHeadsUpTable>();
globalThis.__riverRoomHeadsUpTables = memoryTables;
const memorySeats = globalThis.__riverRoomHeadsUpSeats ?? new Map<string, HeadsUpSeatRow[]>();
globalThis.__riverRoomHeadsUpSeats = memorySeats;

/** Test seam only: the memory branch is process-global, so suites must not let tables leak into each other. */
export function __resetHeadsUpTablesForTest(): void {
  memoryTables.clear();
  memorySeats.clear();
}

export function __backdateHeadsUpTableStartForTest(tableId: string, startedAt: string): void {
  const table = memoryTables.get(tableId);
  if (!table) return;
  memoryTables.set(tableId, { ...table, startedAt });
}

function cloneTable(table: StoredHeadsUpTable): StoredHeadsUpTable {
  return { ...table };
}

const TABLE_COLUMNS =
  "id, host_id, tier, stake, status, version, invitee_id, game_id, winner_id, created_at, started_at, settled_at";

interface TableRow {
  id: string;
  host_id: string;
  tier: string;
  stake: number | string;
  status: string;
  version: number | string;
  invitee_id: string | null;
  game_id: string | null;
  winner_id: string | null;
  created_at: string;
  started_at: string | null;
  settled_at: string | null;
}

interface SeatRow {
  seat: number;
  player_id: string;
  token: string;
  joined_at: string;
  stake_correlation_id: string | null;
}

function seatFromRow(row: SeatRow): HeadsUpSeatRow {
  return {
    seat: Number(row.seat) as 0 | 1,
    playerId: String(row.player_id),
    token: String(row.token),
    joinedAt: String(row.joined_at),
    stakeCorrelationId: row.stake_correlation_id ? String(row.stake_correlation_id) : null,
  };
}

function fromRow(row: TableRow): StoredHeadsUpTable {
  return {
    id: String(row.id),
    hostId: String(row.host_id),
    tier: row.tier as StakesTier,
    stake: Number(row.stake),
    status: String(row.status) as HeadsUpTableStatus,
    version: Number(row.version),
    inviteeId: row.invitee_id ? String(row.invitee_id) : null,
    gameId: row.game_id ? String(row.game_id) : null,
    winnerId: row.winner_id ? String(row.winner_id) : null,
    createdAt: String(row.created_at),
    startedAt: row.started_at ? String(row.started_at) : null,
    settledAt: row.settled_at ? String(row.settled_at) : null,
  };
}

export async function getHeadsUpTableById(id: string): Promise<StoredHeadsUpTable | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = memoryTables.get(id);
    return found ? cloneTable(found) : null;
  }
  const { data, error } = await supabase
    .from("heads_up_tables")
    .select(TABLE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load that heads-up table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

/** The table currently linked to this game_id, if any -- used by the stale-table refund sweep. */
export async function getHeadsUpTableByGameId(gameId: string): Promise<StoredHeadsUpTable | null> {
  const supabase = adminClient();
  if (!supabase) {
    for (const table of memoryTables.values()) {
      if (table.gameId === gameId) return cloneTable(table);
    }
    return null;
  }
  const { data, error } = await supabase
    .from("heads_up_tables")
    .select(TABLE_COLUMNS)
    .eq("game_id", gameId)
    .maybeSingle();
  if (error) throw new Error(`Could not load that heads-up table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

/**
 * Active tables decided or double-forfeited without being settled. The ordinary stale sweep only sees games still
 * "playing".
 */
export async function getStaleActiveHeadsUpTables(
  cutoffIso: string,
  limit: number,
): Promise<StoredHeadsUpTable[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryTables.values()]
      .filter((table) => table.status === "active" && table.gameId && (table.startedAt ?? table.createdAt) < cutoffIso)
      .sort((a, b) => (a.startedAt ?? a.createdAt).localeCompare(b.startedAt ?? b.createdAt))
      .slice(0, limit)
      .map(cloneTable);
  }
  const { data, error } = await supabase
    .from("heads_up_tables")
    .select(TABLE_COLUMNS)
    .eq("status", "active")
    .not("game_id", "is", null)
    .lt("started_at", cutoffIso)
    .order("started_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(`Could not load stale heads-up tables: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as TableRow));
}

export async function getHeadsUpSeats(tableId: string): Promise<HeadsUpSeatRow[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...(memorySeats.get(tableId) ?? [])].sort((a, b) => a.seat - b.seat);
  }
  const { data, error } = await supabase
    .from("heads_up_table_players")
    .select("seat, player_id, token, joined_at, stake_correlation_id")
    .eq("table_id", tableId)
    .order("seat", { ascending: true });
  if (error) throw new Error(`Could not load that table's seats: ${error.message}`);
  return (data ?? []).map((row) => seatFromRow(row as SeatRow));
}

export async function getHeadsUpTablesInvitingPlayer(playerId: string): Promise<StoredHeadsUpTable[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryTables.values()]
      .filter((table) => table.status === "waiting" && table.inviteeId === playerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(cloneTable);
  }
  const { data, error } = await supabase
    .from("heads_up_tables")
    .select(TABLE_COLUMNS)
    .eq("status", "waiting")
    .eq("invitee_id", playerId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load your heads-up invites: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as TableRow));
}

export async function getActiveHeadsUpTableFor(playerId: string): Promise<StoredHeadsUpTable | null> {
  const supabase = adminClient();
  if (!supabase) {
    const seatedTableIds = new Set(
      [...memorySeats.entries()].filter(([, seats]) => seats.some((s) => s.playerId === playerId)).map(([id]) => id),
    );
    const candidates = [...memoryTables.values()]
      .filter((table) => seatedTableIds.has(table.id) && (table.status === "waiting" || table.status === "active"))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return candidates[0] ? cloneTable(candidates[0]) : null;
  }

  const { data: seatRows, error: seatError } = await supabase
    .from("heads_up_table_players")
    .select("table_id")
    .eq("player_id", playerId);
  if (seatError) throw new Error(`Could not load your heads-up tables: ${seatError.message}`);
  const tableIds = [...new Set((seatRows ?? []).map((row) => String(row.table_id)))];
  if (tableIds.length === 0) return null;

  const { data, error } = await supabase
    .from("heads_up_tables")
    .select(TABLE_COLUMNS)
    .in("id", tableIds)
    .in("status", ["waiting", "active"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load your heads-up table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

export async function findOpenHeadsUpTable(tier: StakesTier, callerId: string): Promise<StoredHeadsUpTable | null> {
  const supabase = adminClient();
  if (!supabase) {
    const candidates = [...memoryTables.values()]
      .filter((table) => table.status === "waiting" && table.tier === tier && table.inviteeId === null && table.hostId !== callerId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return candidates[0] ? cloneTable(candidates[0]) : null;
  }

  const { data, error } = await supabase
    .from("heads_up_tables")
    .select(TABLE_COLUMNS)
    .eq("status", "waiting")
    .eq("tier", tier)
    .is("invitee_id", null)
    .neq("host_id", callerId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not search for an open heads-up table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

export async function getOpenHeadsUpTables(): Promise<StoredHeadsUpTable[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryTables.values()]
      .filter((table) => table.status === "waiting")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(cloneTable);
  }
  const { data, error } = await supabase
    .from("heads_up_tables")
    .select(TABLE_COLUMNS)
    .eq("status", "waiting")
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw new Error(`Could not load open heads-up tables: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as TableRow));
}

export async function createHeadsUpTableRow(
  hostId: string,
  tier: StakesTier,
  stake: number,
  inviteeId: string | null,
): Promise<StoredHeadsUpTable> {
  const supabase = adminClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const table: StoredHeadsUpTable = {
      id: randomUUID(),
      hostId,
      tier,
      stake,
      status: "waiting",
      version: 1,
      inviteeId,
      gameId: null,
      winnerId: null,
      createdAt: now,
      startedAt: null,
      settledAt: null,
    };
    memoryTables.set(table.id, cloneTable(table));
    memorySeats.set(table.id, []);
    return cloneTable(table);
  }

  const { data, error } = await supabase
    .from("heads_up_tables")
    .insert({ host_id: hostId, tier, stake, status: "waiting", version: 1, invitee_id: inviteeId })
    .select(TABLE_COLUMNS)
    .single();
  if (error) throw new Error(`Could not open a heads-up table: ${error.message}`);
  return fromRow(data as TableRow);
}

export async function claimHeadsUpSeat(
  tableId: string,
  playerId: string,
  token: string,
  stakeCorrelationId: string,
): Promise<{ seat: 0 | 1; seatedCount: number; hostId: string }> {
  const supabase = adminClient();

  if (!supabase) {
    const table = memoryTables.get(tableId);
    if (!table) throw new HeadsUpTableNotJoinable("No such table.");
    if (table.status !== "waiting") throw new HeadsUpTableNotJoinable("That table is no longer taking players.");
    if (table.inviteeId !== null && table.inviteeId !== playerId && table.hostId !== playerId) {
      throw new HeadsUpTableNotJoinable("This table is reserved for someone else.");
    }
    const seats = memorySeats.get(tableId) ?? [];
    if (seats.some((s) => s.playerId === playerId)) {
      throw new HeadsUpTableNotJoinable("You are already seated at that table.");
    }
    if (seats.length >= 2) throw new HeadsUpTableNotJoinable("That table is full.");
    const seat: 0 | 1 = seats.some((s) => s.seat === 0) ? 1 : 0;
    const next = [...seats, { seat, playerId, token, joinedAt: new Date().toISOString(), stakeCorrelationId }];
    memorySeats.set(tableId, next);
    return { seat, seatedCount: next.length, hostId: table.hostId };
  }

  const { data, error } = await supabase
    .rpc("claim_heads_up_seat", {
      p_table_id: tableId,
      p_player_id: playerId,
      p_token: token,
      p_stake_correlation_id: stakeCorrelationId,
    })
    .single();
  if (error) {
    if (error.code === "23505") throw new HeadsUpTableNotJoinable("You are already seated at that table.");
    if (error.code === "P0001") throw new HeadsUpTableNotJoinable(error.message);
    throw new Error(`Could not join that heads-up table: ${error.message}`);
  }
  const result = data as { seat: number; seated_count: number; host_id: string };
  return { seat: result.seat as 0 | 1, seatedCount: result.seated_count, hostId: String(result.host_id) };
}

/**
 * The one transition out of 'waiting'. Null when the guard failed. Checks the exact players and tokens in seat
 * order, not just the count, in case a seat changed hands since the game was built.
 */
export async function dealHeadsUpTable(input: {
  tableId: string;
  seats: HeadsUpSeatRow[];
  gameId: string;
}): Promise<StoredHeadsUpTable | null> {
  const supabase = adminClient();
  const now = new Date().toISOString();
  const playerIds = input.seats.map((seat) => seat.playerId);
  const tokens = input.seats.map((seat) => seat.token);

  if (!supabase) {
    const table = memoryTables.get(input.tableId);
    if (!table || table.status !== "waiting") return null;
    const seated = [...(memorySeats.get(input.tableId) ?? [])].sort((a, b) => a.seat - b.seat);
    const matches = seated.length === 2
      && seated.every((seat, index) => seat.playerId === playerIds[index] && seat.token === tokens[index]);
    if (!matches) return null;
    const dealt: StoredHeadsUpTable = {
      ...table,
      status: "active",
      gameId: input.gameId,
      version: table.version + 1,
      startedAt: now,
    };
    memoryTables.set(input.tableId, cloneTable(dealt));
    return cloneTable(dealt);
  }

  const { data, error } = await supabase
    .rpc("deal_heads_up_table", {
      p_table_id: input.tableId,
      p_game_id: input.gameId,
      p_player_ids: playerIds,
      p_tokens: tokens,
    })
    .single();
  if (error) {
    if (error.code === "P0001") return null;
    throw new Error(`Could not start that heads-up table: ${error.message}`);
  }
  return data ? fromRow(data as TableRow) : null;
}

export async function cancelEmptyHeadsUpTable(tableId: string, hostId: string): Promise<boolean> {
  const supabase = adminClient();

  if (!supabase) {
    const table = memoryTables.get(tableId);
    if (!table || table.status !== "waiting" || table.hostId !== hostId) return false;
    if ((memorySeats.get(tableId) ?? []).length > 0) return false;
    memoryTables.delete(tableId);
    memorySeats.delete(tableId);
    return true;
  }

  const { data, error } = await supabase
    .rpc("cancel_empty_heads_up_table", { p_table_id: tableId, p_host_id: hostId })
    .maybeSingle();
  if (error) throw new Error(`Could not clean up that heads-up table: ${error.message}`);
  return Boolean(data);
}

export async function leaveHeadsUpTable(
  tableId: string,
  playerId: string,
): Promise<HeadsUpSeatRow | null> {
  const supabase = adminClient();

  if (!supabase) {
    const table = memoryTables.get(tableId);
    if (!table || table.status !== "waiting") return null;
    const seats = memorySeats.get(tableId) ?? [];
    const left = seats.find((s) => s.playerId === playerId);
    if (!left) return null;
    const remaining = seats.filter((s) => s.playerId !== playerId);
    memorySeats.set(tableId, remaining);
    if (remaining.length === 0) {
      memoryTables.set(tableId, { ...table, status: "cancelled" });
    } else if (table.hostId === playerId) {
      const newHost = [...remaining].sort((a, b) => a.seat - b.seat)[0];
      memoryTables.set(tableId, { ...table, hostId: newHost.playerId });
    }
    return left;
  }

  const { data, error } = await supabase
    .rpc("leave_heads_up_table", { p_table_id: tableId, p_player_id: playerId })
    .maybeSingle();
  if (error) throw new Error(`Could not leave that heads-up table: ${error.message}`);
  // A null composite can come back as a row of nulls rather than null.
  if (!data || !(data as SeatRow).player_id) return null;
  return seatFromRow(data as SeatRow);
}

/** Null on a lost race, and null must never be paid. */
export async function settleHeadsUpTable(
  current: StoredHeadsUpTable,
  winnerId: string,
): Promise<StoredHeadsUpTable | null> {
  const supabase = adminClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const stored = memoryTables.get(current.id);
    if (!stored || stored.status !== "active" || stored.version !== current.version) return null;
    const updated: StoredHeadsUpTable = {
      ...stored,
      status: "completed",
      winnerId,
      version: stored.version + 1,
      settledAt: now,
    };
    memoryTables.set(current.id, cloneTable(updated));
    return cloneTable(updated);
  }

  const { data, error } = await supabase
    .rpc("settle_heads_up_table", {
      p_table_id: current.id,
      p_expected_version: current.version,
      p_winner_id: winnerId,
    })
    .single();
  if (error) {
    // A guard-only function returns no row rather than raising, but the
    // Supabase client still surfaces "no rows" as an error on .single().
    if (error.code === "PGRST116") return null;
    throw new Error(`Could not settle that heads-up table: ${error.message}`);
  }
  // A null composite can come back as a row of nulls rather than null.
  return (data as TableRow | null)?.id ? fromRow(data as TableRow) : null;
}

/** Refunds nobody by itself: the caller refunds each seat's original fee, and only when this returns a row. */
export async function cancelStaleHeadsUpTable(current: StoredHeadsUpTable): Promise<StoredHeadsUpTable | null> {
  const supabase = adminClient();

  if (!supabase) {
    const stored = memoryTables.get(current.id);
    if (!stored || stored.status !== "active" || stored.version !== current.version) return null;
    const updated: StoredHeadsUpTable = { ...stored, status: "cancelled", version: stored.version + 1 };
    memoryTables.set(current.id, cloneTable(updated));
    return cloneTable(updated);
  }

  const { data, error } = await supabase
    .rpc("cancel_stale_heads_up_table", { p_table_id: current.id, p_expected_version: current.version })
    .single();
  if (error) {
    if (error.code === "PGRST116") return null;
    throw new Error(`Could not cancel that heads-up table: ${error.message}`);
  }
  return (data as TableRow | null)?.id ? fromRow(data as TableRow) : null;
}
