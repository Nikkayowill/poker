import "server-only";
import { randomUUID } from "crypto";
import { SEAT_COUNT } from "@/lib/game/engine";
import type { StakesTier } from "@/lib/game/tiers";
import { adminClient } from "./supabase-admin";

/**
 * Sit & Go lobby tables; the hands live in the ordinary games tables. The memory branch must enforce the same
 * guards as the migration's constraints and RPCs.
 */

type SitAndGoTableStatus = "waiting" | "active" | "completed" | "cancelled";

export interface StoredSitAndGoTable {
  id: string;
  hostId: string;
  tier: StakesTier;
  entryFee: number;
  status: SitAndGoTableStatus;
  version: number;
  gameId: string | null;
  prizePool: number | null;
  winnerId: string | null;
  createdAt: string;
  startedAt: string | null;
  settledAt: string | null;
}

export interface SitAndGoSeatRow {
  seat: number;
  playerId: string;
  token: string;
  joinedAt: string;
  /**
   * Ledger id of the fee that paid for this seat, so a refund cannot happen twice. Null only for seats from before
   * the column existed.
   */
  stakeCorrelationId: string | null;
}

export class SitAndGoTableNotJoinable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SitAndGoTableNotJoinable";
  }
}

export const SIT_AND_GO_SEATS = SEAT_COUNT;

declare global {
  var __riverRoomSitAndGoTables: Map<string, StoredSitAndGoTable> | undefined;
  var __riverRoomSitAndGoSeats: Map<string, SitAndGoSeatRow[]> | undefined;
}

const memoryTables = globalThis.__riverRoomSitAndGoTables ?? new Map<string, StoredSitAndGoTable>();
globalThis.__riverRoomSitAndGoTables = memoryTables;
const memorySeats = globalThis.__riverRoomSitAndGoSeats ?? new Map<string, SitAndGoSeatRow[]>();
globalThis.__riverRoomSitAndGoSeats = memorySeats;

/** Test seam only: the memory branch is process-global, so suites must not let tables leak into each other. */
export function __resetSitAndGoTablesForTest(): void {
  memoryTables.clear();
  memorySeats.clear();
}

/** Test seam only: backdates a table's `started_at` so the undealt-table sweep treats it as old enough. */
export function __backdateSitAndGoTableStartForTest(tableId: string, startedAt: string): void {
  const table = memoryTables.get(tableId);
  if (!table) return;
  memoryTables.set(tableId, { ...table, startedAt });
}

function cloneTable(table: StoredSitAndGoTable): StoredSitAndGoTable {
  return { ...table };
}

const TABLE_COLUMNS =
  "id, host_id, tier, entry_fee, status, version, game_id, prize_pool, winner_id, created_at, started_at, settled_at";

interface TableRow {
  id: string;
  host_id: string;
  tier: string;
  entry_fee: number | string;
  status: string;
  version: number | string;
  game_id: string | null;
  prize_pool: number | string | null;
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

function seatFromRow(row: SeatRow): SitAndGoSeatRow {
  return {
    seat: Number(row.seat),
    playerId: String(row.player_id),
    token: String(row.token),
    joinedAt: String(row.joined_at),
    stakeCorrelationId: row.stake_correlation_id ? String(row.stake_correlation_id) : null,
  };
}

function fromRow(row: TableRow): StoredSitAndGoTable {
  return {
    id: String(row.id),
    hostId: String(row.host_id),
    tier: row.tier as StakesTier,
    entryFee: Number(row.entry_fee),
    status: String(row.status) as SitAndGoTableStatus,
    version: Number(row.version),
    gameId: row.game_id ? String(row.game_id) : null,
    prizePool: row.prize_pool === null || row.prize_pool === undefined ? null : Number(row.prize_pool),
    winnerId: row.winner_id ? String(row.winner_id) : null,
    createdAt: String(row.created_at),
    startedAt: row.started_at ? String(row.started_at) : null,
    settledAt: row.settled_at ? String(row.settled_at) : null,
  };
}

export async function getSitAndGoTableById(id: string): Promise<StoredSitAndGoTable | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = memoryTables.get(id);
    return found ? cloneTable(found) : null;
  }
  const { data, error } = await supabase
    .from("sit_and_go_tables")
    .select(TABLE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load that Sit & Go table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

export async function getSitAndGoSeats(tableId: string): Promise<SitAndGoSeatRow[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...(memorySeats.get(tableId) ?? [])].sort((a, b) => a.seat - b.seat);
  }
  const { data, error } = await supabase
    .from("sit_and_go_table_players")
    .select("seat, player_id, token, joined_at, stake_correlation_id")
    .eq("table_id", tableId)
    .order("seat", { ascending: true });
  if (error) throw new Error(`Could not load that table's seats: ${error.message}`);
  return (data ?? []).map((row) => seatFromRow(row as SeatRow));
}

/**
 * Active tables decided or fully forfeited without being settled. The ordinary stale sweep only sees games still
 * "playing".
 */
export async function getStaleActiveSitAndGoTables(
  cutoffIso: string,
  limit: number,
): Promise<StoredSitAndGoTable[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryTables.values()]
      .filter((table) => table.status === "active" && table.gameId && (table.startedAt ?? table.createdAt) < cutoffIso)
      .sort((a, b) => (a.startedAt ?? a.createdAt).localeCompare(b.startedAt ?? b.createdAt))
      .slice(0, limit)
      .map(cloneTable);
  }
  const { data, error } = await supabase
    .from("sit_and_go_tables")
    .select(TABLE_COLUMNS)
    .eq("status", "active")
    .not("game_id", "is", null)
    .lt("started_at", cutoffIso)
    .order("started_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(`Could not load stale Sit & Go tables: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as TableRow));
}

export async function getUndealtActiveSitAndGoTables(
  cutoffIso: string,
  limit: number,
): Promise<StoredSitAndGoTable[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryTables.values()]
      .filter((table) => table.status === "active" && table.gameId === null && (table.startedAt ?? table.createdAt) < cutoffIso)
      .sort((a, b) => (a.startedAt ?? a.createdAt).localeCompare(b.startedAt ?? b.createdAt))
      .slice(0, limit)
      .map(cloneTable);
  }
  const { data, error } = await supabase
    .from("sit_and_go_tables")
    .select(TABLE_COLUMNS)
    .eq("status", "active")
    .is("game_id", null)
    .lt("started_at", cutoffIso)
    .order("started_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(`Could not load undealt Sit & Go tables: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as TableRow));
}

export async function getSeatCountsForSitAndGoTables(tableIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (tableIds.length === 0) return counts;

  const supabase = adminClient();
  if (!supabase) {
    for (const id of tableIds) counts.set(id, (memorySeats.get(id) ?? []).length);
    return counts;
  }

  const { data, error } = await supabase
    .from("sit_and_go_table_players")
    .select("table_id")
    .in("table_id", tableIds);
  if (error) throw new Error(`Could not load registered counts: ${error.message}`);
  for (const row of data ?? []) {
    const id = String(row.table_id);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

export async function getOpenSitAndGoTables(): Promise<StoredSitAndGoTable[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryTables.values()]
      .filter((table) => table.status === "waiting")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(cloneTable);
  }
  const { data, error } = await supabase
    .from("sit_and_go_tables")
    .select(TABLE_COLUMNS)
    .eq("status", "waiting")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Could not load open Sit & Go tables: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as TableRow));
}

export async function getActiveSitAndGoTablesFor(playerId: string): Promise<StoredSitAndGoTable[]> {
  const supabase = adminClient();
  if (!supabase) {
    const registeredTableIds = new Set(
      [...memorySeats.entries()].filter(([, seats]) => seats.some((s) => s.playerId === playerId)).map(([id]) => id),
    );
    return [...memoryTables.values()]
      .filter((table) => registeredTableIds.has(table.id) && (table.status === "waiting" || table.status === "active"))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(cloneTable);
  }

  const { data: seatRows, error: seatError } = await supabase
    .from("sit_and_go_table_players")
    .select("table_id")
    .eq("player_id", playerId);
  if (seatError) throw new Error(`Could not load your Sit & Go tables: ${seatError.message}`);
  const tableIds = [...new Set((seatRows ?? []).map((row) => String(row.table_id)))];
  if (tableIds.length === 0) return [];

  const { data, error } = await supabase
    .from("sit_and_go_tables")
    .select(TABLE_COLUMNS)
    .in("id", tableIds)
    .in("status", ["waiting", "active"])
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load your Sit & Go table: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as TableRow));
}

export async function getSitAndGoTableByGameId(gameId: string): Promise<StoredSitAndGoTable | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = [...memoryTables.values()].find((table) => table.gameId === gameId);
    return found ? cloneTable(found) : null;
  }
  const { data, error } = await supabase
    .from("sit_and_go_tables")
    .select(TABLE_COLUMNS)
    .eq("game_id", gameId)
    .maybeSingle();
  if (error) throw new Error(`Could not load that Sit & Go table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

/** Batched: the stale sweep would otherwise run one query per candidate game. */
export async function getSitAndGoTablesByGameIds(gameIds: string[]): Promise<Map<string, StoredSitAndGoTable>> {
  const result = new Map<string, StoredSitAndGoTable>();
  if (gameIds.length === 0) return result;

  const supabase = adminClient();
  if (!supabase) {
    const wanted = new Set(gameIds);
    for (const table of memoryTables.values()) {
      if (table.gameId && wanted.has(table.gameId)) result.set(table.gameId, cloneTable(table));
    }
    return result;
  }

  const { data, error } = await supabase.from("sit_and_go_tables").select(TABLE_COLUMNS).in("game_id", gameIds);
  if (error) throw new Error(`Could not load Sit & Go tables: ${error.message}`);
  for (const row of data ?? []) {
    const table = fromRow(row as TableRow);
    if (table.gameId) result.set(table.gameId, table);
  }
  return result;
}

export async function createSitAndGoTableRow(
  hostId: string,
  tier: StakesTier,
  entryFee: number,
): Promise<StoredSitAndGoTable> {
  const supabase = adminClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const table: StoredSitAndGoTable = {
      id: randomUUID(),
      hostId,
      tier,
      entryFee,
      status: "waiting",
      version: 1,
      gameId: null,
      prizePool: null,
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
    .from("sit_and_go_tables")
    .insert({ host_id: hostId, tier, entry_fee: entryFee, status: "waiting", version: 1 })
    .select(TABLE_COLUMNS)
    .single();
  if (error) throw new Error(`Could not open a Sit & Go table: ${error.message}`);
  return fromRow(data as TableRow);
}

export async function claimSitAndGoSeat(
  tableId: string,
  playerId: string,
  token: string,
  stakeCorrelationId: string,
): Promise<{ seat: number; seatedCount: number; hostId: string }> {
  const supabase = adminClient();

  if (!supabase) {
    const table = memoryTables.get(tableId);
    if (!table) throw new SitAndGoTableNotJoinable("No such table.");
    if (table.status !== "waiting") throw new SitAndGoTableNotJoinable("That table is no longer taking players.");
    const seats = memorySeats.get(tableId) ?? [];
    if (seats.some((s) => s.playerId === playerId)) {
      throw new SitAndGoTableNotJoinable("You are already registered at that table.");
    }
    if (seats.length >= SIT_AND_GO_SEATS) throw new SitAndGoTableNotJoinable("That table is full.");
    const taken = new Set(seats.map((s) => s.seat));
    let seat = 0;
    while (taken.has(seat)) seat += 1;
    const next = [...seats, { seat, playerId, token, joinedAt: new Date().toISOString(), stakeCorrelationId }];
    memorySeats.set(tableId, next);
    return { seat, seatedCount: next.length, hostId: table.hostId };
  }

  const { data, error } = await supabase
    .rpc("claim_sit_and_go_seat", {
      p_table_id: tableId,
      p_player_id: playerId,
      p_token: token,
      p_stake_correlation_id: stakeCorrelationId,
    })
    .single();
  if (error) {
    if (error.code === "23505") throw new SitAndGoTableNotJoinable("You are already registered at that table.");
    if (error.code === "P0001") throw new SitAndGoTableNotJoinable(error.message);
    throw new Error(`Could not join that Sit & Go table: ${error.message}`);
  }
  const result = data as { seat: number; seated_count: number; host_id: string };
  return { seat: result.seat, seatedCount: result.seated_count, hostId: String(result.host_id) };
}

/**
 * Exact seat count, not >=. Null on a lost race. The caller creates the game only after this returns a row, then
 * calls setSitAndGoGameId.
 */
export async function dealSitAndGoTable(
  tableId: string,
  expectedSeats: number,
): Promise<StoredSitAndGoTable | null> {
  const supabase = adminClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const table = memoryTables.get(tableId);
    if (!table || table.status !== "waiting") return null;
    const seatedCount = (memorySeats.get(tableId) ?? []).length;
    if (seatedCount !== expectedSeats) return null;
    const dealt: StoredSitAndGoTable = {
      ...table,
      status: "active",
      version: table.version + 1,
      startedAt: now,
      prizePool: table.entryFee * seatedCount,
    };
    memoryTables.set(tableId, cloneTable(dealt));
    return cloneTable(dealt);
  }

  const { data, error } = await supabase
    .rpc("deal_sit_and_go_table", { p_table_id: tableId, p_expected_seats: expectedSeats })
    .single();
  if (error) {
    if (error.code === "P0001") return null;
    throw new Error(`Could not start that Sit & Go table: ${error.message}`);
  }
  return data ? fromRow(data as TableRow) : null;
}

export async function setSitAndGoGameId(
  tableId: string,
  gameId: string,
): Promise<StoredSitAndGoTable | null> {
  const supabase = adminClient();

  if (!supabase) {
    const table = memoryTables.get(tableId);
    if (!table || table.status !== "active" || table.gameId !== null) return null;
    // Bumps the version, so a cancel read before the link cannot land on a table now being played.
    const updated: StoredSitAndGoTable = { ...table, gameId, version: table.version + 1 };
    memoryTables.set(tableId, cloneTable(updated));
    return cloneTable(updated);
  }

  const { data, error } = await supabase
    .rpc("set_sit_and_go_game_id", { p_table_id: tableId, p_game_id: gameId })
    .maybeSingle();
  if (error) throw new Error(`Could not record that Sit & Go table's game: ${error.message}`);
  // A null composite can come back as a row of nulls rather than null.
  return (data as TableRow | null)?.id ? fromRow(data as TableRow) : null;
}

export async function cancelEmptySitAndGoTable(tableId: string, hostId: string): Promise<boolean> {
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
    .rpc("cancel_empty_sit_and_go_table", { p_table_id: tableId, p_host_id: hostId })
    .maybeSingle();
  if (error) throw new Error(`Could not clean up that Sit & Go table: ${error.message}`);
  return Boolean(data);
}

export async function leaveSitAndGoTable(
  tableId: string,
  playerId: string,
): Promise<SitAndGoSeatRow | null> {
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
    .rpc("leave_sit_and_go_table", { p_table_id: tableId, p_player_id: playerId })
    .maybeSingle();
  if (error) throw new Error(`Could not leave that Sit & Go table: ${error.message}`);
  // A null composite can come back as a row of nulls rather than null.
  if (!data || !(data as SeatRow).player_id) return null;
  return seatFromRow(data as SeatRow);
}

/** Null on a lost race, and null must never be paid: this guard is why a pool is credited once. */
export async function settleSitAndGoTable(
  current: StoredSitAndGoTable,
  winnerId: string,
): Promise<StoredSitAndGoTable | null> {
  const supabase = adminClient();
  const version = current.version + 1;
  const now = new Date().toISOString();

  if (!supabase) {
    const stored = memoryTables.get(current.id);
    if (!stored || stored.status !== "active" || stored.version !== current.version) return null;
    const updated: StoredSitAndGoTable = {
      ...stored,
      version,
      status: "completed",
      winnerId,
      settledAt: now,
    };
    memoryTables.set(current.id, cloneTable(updated));
    return cloneTable(updated);
  }

  const { data, error } = await supabase
    .from("sit_and_go_tables")
    .update({ version, status: "completed", winner_id: winnerId, settled_at: now })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "active")
    .select(TABLE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not settle that Sit & Go table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

/** Version-guarded, so it cancels at most once. The caller refunds the fees only when this returns a row. */
export async function cancelStaleSitAndGoTable(
  tableId: string,
  expectedVersion: number,
): Promise<StoredSitAndGoTable | null> {
  const supabase = adminClient();

  if (!supabase) {
    const table = memoryTables.get(tableId);
    if (!table || table.status !== "active" || table.version !== expectedVersion) return null;
    const updated: StoredSitAndGoTable = { ...table, status: "cancelled", version: table.version + 1 };
    memoryTables.set(tableId, cloneTable(updated));
    return cloneTable(updated);
  }

  const { data, error } = await supabase
    .rpc("cancel_stale_sit_and_go_table", { p_table_id: tableId, p_expected_version: expectedVersion })
    .maybeSingle();
  if (error) throw new Error(`Could not cancel that Sit & Go table: ${error.message}`);
  // A null composite can come back as a row of nulls rather than null.
  return (data as TableRow | null)?.id ? fromRow(data as TableRow) : null;
}
