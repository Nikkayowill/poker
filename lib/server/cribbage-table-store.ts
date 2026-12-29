import "server-only";
import type { CribbageSeat, CribbageState } from "@/lib/cribbage/engine";
import { seatedTableStore } from "./seated-tables";

export const CRIBBAGE_MAX_SEATS = 4;

/** Long enough for everyone at the table to see how it ended. */
const COMPLETED_TABLE_GRACE_MS = 20_000;

export interface StoredCribbageTable {
  id: string;
  hostId: string;
  stake: number;
  status: "waiting" | "active" | "completed" | "cancelled";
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

declare global {
  var __riverRoomCribbageTables: Map<string, StoredCribbageTable> | undefined;
  var __riverRoomCribbageSeats: Map<string, CribbageSeatRow[]> | undefined;
}

const store = seatedTableStore<StoredCribbageTable, CribbageSeatRow>({
  tables: "cribbage_tables",
  players: "cribbage_table_players",
  rpc: { claim: "claim_cribbage_seat", leave: "leave_cribbage_table", cancelEmpty: "cancel_empty_cribbage_table" },
  noun: "cribbage table",
  columns: [
    "id", "host_id", "stake", "status", "version", "state", "winner_id", "created_at", "started_at", "settled_at",
  ],
  playerColumns: ["seat", "player_id", "joined_at"],
  numbers: ["stake", "version", "seat"],
  capacity: CRIBBAGE_MAX_SEATS,
  alreadySeated: "You are already seated at that table.",
  memory: {
    tables: (globalThis.__riverRoomCribbageTables ??= new Map()),
    players: (globalThis.__riverRoomCribbageSeats ??= new Map()),
  },
});

/** Test seam only: the memory branch is process-global, so suites must not let tables leak into each other. */
export const __resetCribbageTablesForTest = store.resetForTest;

export const getCribbageTableById = store.getById;
/** Seat order is the pegging and dealer turn order. */
export const getCribbageSeats = store.getPlayers;
export const getSeatCountsForTables = store.countPlayers;
export const cancelEmptyCribbageTable = store.cancelEmpty;
export const leaveCribbageTable = store.leave;

export function getOpenCribbageTables(): Promise<StoredCribbageTable[]> {
  return store.list({ filters: [["eq", "status", "waiting"]], orderBy: "created_at", ascending: false, limit: 100 });
}

/**
 * The table a player is at. One they have quit plays on without them, so it only counts if `includeLeft` asks for it
 * and there is no other.
 */
export async function getActiveCribbageTableFor(
  playerId: string,
  { includeLeft = false } = {},
): Promise<StoredCribbageTable | null> {
  const tables = await store.listFor(playerId, [["in", "status", ["waiting", "active"]]]);
  let left: StoredCribbageTable | null = null;
  for (const table of tables) {
    const forfeited = table.state?.forfeited ?? [];
    if (forfeited.length === 0) return table;
    const seat = (await store.getPlayers(table.id)).find((player) => player.playerId === playerId)?.seat;
    if (seat === undefined || !forfeited.includes(seat)) return table;
    left ??= table;
  }
  return includeLeft ? left : null;
}

export async function getRecentlyCompletedCribbageTableFor(playerId: string): Promise<StoredCribbageTable | null> {
  const cutoff = new Date(Date.now() - COMPLETED_TABLE_GRACE_MS).toISOString();
  const tables = await store.listFor(
    playerId,
    [["eq", "status", "completed"], ["gte", "settled_at", cutoff]],
    "settled_at",
  );
  return tables[0] ?? null;
}

/** The caller may pick the id, so the stake's ledger entry can name the table before the table exists. */
export function createCribbageTableRow(hostId: string, stake: number, id?: string): Promise<StoredCribbageTable> {
  return store.create({ hostId, stake, state: null }, id);
}

export function claimCribbageSeat(tableId: string, playerId: string) {
  return store.claimSeat(tableId, playerId, {});
}

/** The one transition out of 'waiting'. */
export function dealCribbageTable(input: {
  tableId: string;
  actorId: string;
  requireHost: boolean;
  expectedSeats: number;
  state: CribbageState;
}): Promise<StoredCribbageTable | null> {
  return store.transition(
    "start",
    input.tableId,
    {
      name: "deal_cribbage_table",
      args: {
        p_actor_id: input.actorId,
        p_require_host: input.requireHost,
        p_expected_seats: input.expectedSeats,
        p_state: input.state,
      },
    },
    (table, seated) => {
      if (table.status !== "waiting" || seated.length !== input.expectedSeats) return null;
      if (input.requireHost && table.hostId !== input.actorId) return null;
      // Someone leaving while another player joined can leave a gap, and the hand is dealt for seats 0 upward.
      seated.forEach((player, index) => { player.seat = index as CribbageSeat; });
      return { status: "active", state: input.state, startedAt: new Date().toISOString() };
    },
  );
}

export function advanceCribbageTable(
  current: StoredCribbageTable,
  next: CribbageState,
  settle: { winnerId: string | null } | null,
): Promise<StoredCribbageTable | null> {
  return store.updateActive("save", current, {
    status: settle ? "completed" : "active",
    state: next,
    winnerId: settle ? settle.winnerId : null,
    settledAt: settle ? new Date().toISOString() : null,
  });
}
