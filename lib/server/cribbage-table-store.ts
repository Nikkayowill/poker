import "server-only";
import { randomUUID } from "crypto";
import type { CribbageSeat, CribbageState } from "@/lib/cribbage/engine";
import { adminClient } from "./supabase-admin";

/**
 * Cribbage tables. The memory branch must enforce the same guards as the migration's constraints and RPCs: tests
 * and no-env dev run on it.
 */

export const CRIBBAGE_MAX_SEATS = 4;

type CribbageTableStatus = "waiting" | "active" | "completed" | "cancelled";

export interface StoredCribbageTable {
  id: string;
  hostId: string;
  stake: number;
  status: CribbageTableStatus;
  version: number;
  state: CribbageState | null;
  winnerId: string | null;
  createdAt: string;
  startedAt: string | null;
  settledAt: string | null;
}

export interface CribbageSeatRow {
  seat: CribbageSeat;
  playerId: string;
  joinedAt: string;
}

export class CribbageTableNotJoinable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CribbageTableNotJoinable";
  }
}

declare global {
  var __riverRoomCribbageTables: Map<string, StoredCribbageTable> | undefined;
  var __riverRoomCribbageSeats: Map<string, CribbageSeatRow[]> | undefined;
}

const memoryTables = globalThis.__riverRoomCribbageTables ?? new Map<string, StoredCribbageTable>();
globalThis.__riverRoomCribbageTables = memoryTables;
const memorySeats = globalThis.__riverRoomCribbageSeats ?? new Map<string, CribbageSeatRow[]>();
globalThis.__riverRoomCribbageSeats = memorySeats;

/** Test seam only: the memory branch is process-global, so suites must not let tables leak into each other. */
export function __resetCribbageTablesForTest(): void {
  memoryTables.clear();
  memorySeats.clear();
}

function cloneTable(table: StoredCribbageTable): StoredCribbageTable {
  return { ...table, state: table.state ? structuredClone(table.state) : null };
}

const TABLE_COLUMNS = "id, host_id, stake, status, version, state, winner_id, created_at, started_at, settled_at";

interface TableRow {
  id: string;
  host_id: string;
  stake: number | string;
  status: string;
  version: number | string;
  state: unknown;
  winner_id: string | null;
  created_at: string;
  started_at: string | null;
  settled_at: string | null;
}

function fromRow(row: TableRow): StoredCribbageTable {
  return {
    id: String(row.id),
    hostId: String(row.host_id),
    stake: Number(row.stake),
    status: String(row.status) as CribbageTableStatus,
    version: Number(row.version),
    state: (row.state as CribbageState | null) ?? null,
    winnerId: row.winner_id ? String(row.winner_id) : null,
    createdAt: String(row.created_at),
    startedAt: row.started_at ? String(row.started_at) : null,
    settledAt: row.settled_at ? String(row.settled_at) : null,
  };
}

export async function getCribbageTableById(id: string): Promise<StoredCribbageTable | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = memoryTables.get(id);
    return found ? cloneTable(found) : null;
  }
  const { data, error } = await supabase
    .from("cribbage_tables")
    .select(TABLE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load that cribbage table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

/** Every seat at a table, ordered by seat number; this is the pegging/dealer turn order. */
export async function getCribbageSeats(tableId: string): Promise<CribbageSeatRow[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...(memorySeats.get(tableId) ?? [])].sort((a, b) => a.seat - b.seat);
  }
  const { data, error } = await supabase
    .from("cribbage_table_players")
    .select("seat, player_id, joined_at")
    .eq("table_id", tableId)
    .order("seat", { ascending: true });
  if (error) throw new Error(`Could not load that table's seats: ${error.message}`);
  return (data ?? []).map((row) => ({
    seat: Number(row.seat),
    playerId: String(row.player_id),
    joinedAt: String(row.joined_at),
  }));
}

export async function getSeatCountsForTables(tableIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (tableIds.length === 0) return counts;

  const supabase = adminClient();
  if (!supabase) {
    for (const id of tableIds) counts.set(id, (memorySeats.get(id) ?? []).length);
    return counts;
  }

  const { data, error } = await supabase
    .from("cribbage_table_players")
    .select("table_id")
    .in("table_id", tableIds);
  if (error) throw new Error(`Could not load seated counts: ${error.message}`);
  for (const row of data ?? []) {
    const id = String(row.table_id);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

export async function getOpenCribbageTables(): Promise<StoredCribbageTable[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryTables.values()]
      .filter((table) => table.status === "waiting")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(cloneTable);
  }
  const { data, error } = await supabase
    .from("cribbage_tables")
    .select(TABLE_COLUMNS)
    .eq("status", "waiting")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Could not load open cribbage tables: ${error.message}`);
  return (data ?? []).map((row) => fromRow(row as TableRow));
}

export async function getActiveCribbageTableFor(playerId: string): Promise<StoredCribbageTable | null> {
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
    .from("cribbage_table_players")
    .select("table_id")
    .eq("player_id", playerId);
  if (seatError) throw new Error(`Could not load your cribbage tables: ${seatError.message}`);
  const tableIds = [...new Set((seatRows ?? []).map((row) => String(row.table_id)))];
  if (tableIds.length === 0) return null;

  const { data, error } = await supabase
    .from("cribbage_tables")
    .select(TABLE_COLUMNS)
    .in("id", tableIds)
    .in("status", ["waiting", "active"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load your cribbage table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

const COMPLETED_TABLE_GRACE_MS = 20_000;

export async function getRecentlyCompletedCribbageTableFor(playerId: string): Promise<StoredCribbageTable | null> {
  const supabase = adminClient();
  const cutoff = Date.now() - COMPLETED_TABLE_GRACE_MS;

  if (!supabase) {
    const seatedTableIds = new Set(
      [...memorySeats.entries()].filter(([, seats]) => seats.some((s) => s.playerId === playerId)).map(([id]) => id),
    );
    const candidates = [...memoryTables.values()]
      .filter(
        (t) =>
          seatedTableIds.has(t.id)
          && t.status === "completed"
          && t.settledAt !== null
          && Date.parse(t.settledAt) >= cutoff,
      )
      .sort((a, b) => (b.settledAt ?? "").localeCompare(a.settledAt ?? ""));
    return candidates[0] ? cloneTable(candidates[0]) : null;
  }

  const { data: seatRows, error: seatError } = await supabase
    .from("cribbage_table_players")
    .select("table_id")
    .eq("player_id", playerId);
  if (seatError) throw new Error(`Could not load your cribbage tables: ${seatError.message}`);
  const tableIds = [...new Set((seatRows ?? []).map((row) => String(row.table_id)))];
  if (tableIds.length === 0) return null;

  const { data, error } = await supabase
    .from("cribbage_tables")
    .select(TABLE_COLUMNS)
    .in("id", tableIds)
    .eq("status", "completed")
    .gte("settled_at", new Date(cutoff).toISOString())
    .order("settled_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load your cribbage table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}

/** The caller may pick the id, so the stake's ledger entry can name the table before the table exists. */
export async function createCribbageTableRow(
  hostId: string,
  stake: number,
  id: string = randomUUID(),
): Promise<StoredCribbageTable> {
  const supabase = adminClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const table: StoredCribbageTable = {
      id,
      hostId,
      stake,
      status: "waiting",
      version: 1,
      state: null,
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
    .from("cribbage_tables")
    .insert({ id, host_id: hostId, stake, status: "waiting", version: 1 })
    .select(TABLE_COLUMNS)
    .single();
  if (error) throw new Error(`Could not open a cribbage table: ${error.message}`);
  return fromRow(data as TableRow);
}

export async function claimCribbageSeat(
  tableId: string,
  playerId: string,
): Promise<{ seat: CribbageSeat; seatedCount: number; hostId: string }> {
  const supabase = adminClient();

  if (!supabase) {
    const table = memoryTables.get(tableId);
    if (!table) throw new CribbageTableNotJoinable("No such table.");
    if (table.status !== "waiting") throw new CribbageTableNotJoinable("That table is no longer taking players.");
    const seats = memorySeats.get(tableId) ?? [];
    if (seats.some((s) => s.playerId === playerId)) {
      throw new CribbageTableNotJoinable("You are already seated at that table.");
    }
    if (seats.length >= CRIBBAGE_MAX_SEATS) throw new CribbageTableNotJoinable("That table is full.");
    // The lowest open seat, not the seated count: an earlier leave can have left a gap.
    const taken = new Set(seats.map((s) => s.seat));
    let seat = 0;
    while (taken.has(seat)) seat += 1;
    const next = [...seats, { seat: seat as CribbageSeat, playerId, joinedAt: new Date().toISOString() }];
    memorySeats.set(tableId, next);
    return { seat, seatedCount: next.length, hostId: table.hostId };
  }

  const { data, error } = await supabase
    .rpc("claim_cribbage_seat", { p_table_id: tableId, p_player_id: playerId })
    .single();
  if (error) {
    if (error.code === "23505") throw new CribbageTableNotJoinable("You are already seated at that table.");
    if (error.code === "P0001") throw new CribbageTableNotJoinable(error.message);
    throw new Error(`Could not join that cribbage table: ${error.message}`);
  }
  const result = data as { seat: number; seated_count: number; host_id: string };
  return { seat: result.seat as CribbageSeat, seatedCount: result.seated_count, hostId: String(result.host_id) };
}

/** The one transition out of 'waiting'. Null when the guard failed; nothing was written and nothing may be paid. */
export async function dealCribbageTable(input: {
  tableId: string;
  actorId: string;
  requireHost: boolean;
  expectedSeats: number;
  state: CribbageState;
}): Promise<StoredCribbageTable | null> {
  const supabase = adminClient();
  const now = new Date().toISOString();

  if (!supabase) {
    const table = memoryTables.get(input.tableId);
    if (!table || table.status !== "waiting") return null;
    if (input.requireHost && table.hostId !== input.actorId) return null;
    const seatedCount = (memorySeats.get(input.tableId) ?? []).length;
    if (seatedCount !== input.expectedSeats) return null;
    const dealt: StoredCribbageTable = {
      ...table,
      status: "active",
      state: structuredClone(input.state),
      version: table.version + 1,
      startedAt: now,
    };
    memoryTables.set(input.tableId, cloneTable(dealt));
    return cloneTable(dealt);
  }

  const { data, error } = await supabase
    .rpc("deal_cribbage_table", {
      p_table_id: input.tableId,
      p_actor_id: input.actorId,
      p_require_host: input.requireHost,
      p_expected_seats: input.expectedSeats,
      p_state: input.state,
    })
    .single();
  if (error) {
    if (error.code === "P0001") return null;
    throw new Error(`Could not start that cribbage table: ${error.message}`);
  }
  return data ? fromRow(data as TableRow) : null;
}

export async function cancelEmptyCribbageTable(tableId: string, hostId: string): Promise<boolean> {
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
    .rpc("cancel_empty_cribbage_table", { p_table_id: tableId, p_host_id: hostId })
    .maybeSingle();
  if (error) throw new Error(`Could not clean up that cribbage table: ${error.message}`);
  return Boolean(data);
}

export async function leaveCribbageTable(
  tableId: string,
  playerId: string,
): Promise<CribbageSeatRow | null> {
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
    .rpc("leave_cribbage_table", { p_table_id: tableId, p_player_id: playerId })
    .maybeSingle();
  if (error) throw new Error(`Could not leave that cribbage table: ${error.message}`);
  const row = data as { seat: number; player_id: string | null; joined_at: string } | null;
  // A null composite can come back as a row of nulls rather than null.
  if (!row?.player_id) return null;
  return { seat: row.seat as CribbageSeat, playerId: String(row.player_id), joinedAt: String(row.joined_at) };
}

/** Writes the next state only if nobody else did. Null on a lost race, and the caller must not pay on null. */
export async function advanceCribbageTable(
  current: StoredCribbageTable,
  next: CribbageState,
  settle: { winnerId: string | null } | null,
): Promise<StoredCribbageTable | null> {
  const supabase = adminClient();
  const version = current.version + 1;
  const now = new Date().toISOString();
  const status: CribbageTableStatus = settle ? "completed" : "active";

  if (!supabase) {
    const stored = memoryTables.get(current.id);
    if (!stored || stored.status !== "active" || stored.version !== current.version) return null;
    const updated: StoredCribbageTable = {
      ...stored,
      version,
      status,
      state: next,
      winnerId: settle ? settle.winnerId : null,
      settledAt: settle ? now : null,
    };
    memoryTables.set(current.id, cloneTable(updated));
    return cloneTable(updated);
  }

  const { data, error } = await supabase
    .from("cribbage_tables")
    .update({
      version,
      status,
      state: next,
      winner_id: settle ? settle.winnerId : null,
      settled_at: settle ? now : null,
    })
    .eq("id", current.id)
    .eq("version", current.version)
    .eq("status", "active")
    .select(TABLE_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`Could not save that cribbage table: ${error.message}`);
  return data ? fromRow(data as TableRow) : null;
}
