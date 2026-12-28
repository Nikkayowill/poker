import "server-only";
import { SEAT_COUNT } from "@/lib/game/engine";
import type { StakesTier } from "@/lib/game/tiers";
import { seatedTableStore } from "./seated-tables";

/** Sit & Go lobby tables; the hands live in the ordinary games tables. */

export interface StoredSitAndGoTable {
  id: string;
  hostId: string;
  tier: StakesTier;
  entryFee: number;
  status: "waiting" | "active" | "completed" | "cancelled";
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
  readonly name = "SitAndGoTableNotJoinable";
}

export const SIT_AND_GO_SEATS = SEAT_COUNT;

declare global {
  var __riverRoomSitAndGoTables: Map<string, StoredSitAndGoTable> | undefined;
  var __riverRoomSitAndGoSeats: Map<string, SitAndGoSeatRow[]> | undefined;
}

const memoryTables = (globalThis.__riverRoomSitAndGoTables ??= new Map());
const memorySeats = (globalThis.__riverRoomSitAndGoSeats ??= new Map());

const store = seatedTableStore<StoredSitAndGoTable, SitAndGoSeatRow>({
  tables: "sit_and_go_tables",
  players: "sit_and_go_table_players",
  rpc: { claim: "claim_sit_and_go_seat", leave: "leave_sit_and_go_table", cancelEmpty: "cancel_empty_sit_and_go_table" },
  noun: "Sit & Go table",
  columns: [
    "id", "host_id", "tier", "entry_fee", "status", "version", "game_id", "prize_pool", "winner_id",
    "created_at", "started_at", "settled_at",
  ],
  playerColumns: ["seat", "player_id", "token", "joined_at", "stake_correlation_id"],
  numbers: ["entry_fee", "version", "prize_pool", "seat"],
  capacity: SIT_AND_GO_SEATS,
  alreadySeated: "You are already registered at that table.",
  NotJoinable: SitAndGoTableNotJoinable,
  memory: { tables: memoryTables, players: memorySeats },
});

/** Test seam only: the memory branch is process-global, so suites must not let tables leak into each other. */
export const __resetSitAndGoTablesForTest = store.resetForTest;

/** Test seam only: backdates a table's `started_at` so the undealt-table sweep treats it as old enough. */
export function __backdateSitAndGoTableStartForTest(tableId: string, startedAt: string): void {
  const table = memoryTables.get(tableId);
  if (table) memoryTables.set(tableId, { ...table, startedAt });
}

export const getSitAndGoTableById = store.getById;
export const getSitAndGoSeats = store.getPlayers;
export const getSeatCountsForSitAndGoTables = store.countPlayers;
export const cancelEmptySitAndGoTable = store.cancelEmpty;
export const leaveSitAndGoTable = store.leave;

/**
 * Active tables decided or fully forfeited without being settled. The ordinary stale sweep only sees games still
 * "playing".
 */
export function getStaleActiveSitAndGoTables(cutoffIso: string, limit: number): Promise<StoredSitAndGoTable[]> {
  return store.list({
    filters: [["eq", "status", "active"], ["notNull", "game_id"], ["lt", "started_at", cutoffIso]],
    orderBy: "started_at",
    ascending: true,
    limit,
  });
}

/** Tables marked active whose game was never created. */
export function getUndealtActiveSitAndGoTables(cutoffIso: string, limit: number): Promise<StoredSitAndGoTable[]> {
  return store.list({
    filters: [["eq", "status", "active"], ["null", "game_id"], ["lt", "started_at", cutoffIso]],
    orderBy: "started_at",
    ascending: true,
    limit,
  });
}

export function getOpenSitAndGoTables(): Promise<StoredSitAndGoTable[]> {
  return store.list({ filters: [["eq", "status", "waiting"]], orderBy: "created_at", ascending: false, limit: 100 });
}

export function getActiveSitAndGoTablesFor(playerId: string): Promise<StoredSitAndGoTable[]> {
  return store.listFor(playerId, [["in", "status", ["waiting", "active"]]]);
}

export function getSitAndGoTableByGameId(gameId: string): Promise<StoredSitAndGoTable | null> {
  return store.findOne([["eq", "game_id", gameId]]);
}

/** Batched: the stale sweep would otherwise run one query per candidate game. */
export async function getSitAndGoTablesByGameIds(gameIds: string[]): Promise<Map<string, StoredSitAndGoTable>> {
  if (gameIds.length === 0) return new Map();
  const tables = await store.list({ filters: [["in", "game_id", gameIds]], orderBy: "created_at", ascending: true });
  return new Map(tables.flatMap((table) => (table.gameId ? [[table.gameId, table] as const] : [])));
}

export function createSitAndGoTableRow(
  hostId: string,
  tier: StakesTier,
  entryFee: number,
): Promise<StoredSitAndGoTable> {
  return store.create({ hostId, tier, entryFee, gameId: null, prizePool: null });
}

export function claimSitAndGoSeat(tableId: string, playerId: string, token: string, stakeCorrelationId: string) {
  return store.claimSeat(tableId, playerId, { token, stakeCorrelationId });
}

/**
 * Exact seat count, not >=. The caller creates the game only after this returns a row, then calls
 * setSitAndGoGameId.
 */
export function dealSitAndGoTable(tableId: string, expectedSeats: number): Promise<StoredSitAndGoTable | null> {
  return store.transition(
    "start",
    tableId,
    { name: "deal_sit_and_go_table", args: { p_expected_seats: expectedSeats } },
    (table, seated) =>
      table.status === "waiting" && seated.length === expectedSeats
        ? { status: "active", startedAt: new Date().toISOString(), prizePool: table.entryFee * seated.length }
        : null,
  );
}

/** Bumps the version, so a cancel read before the link cannot land on a table now being played. */
export function setSitAndGoGameId(tableId: string, gameId: string): Promise<StoredSitAndGoTable | null> {
  return store.transition(
    "record the game of",
    tableId,
    { name: "set_sit_and_go_game_id", args: { p_game_id: gameId } },
    (table) => (table.status === "active" && table.gameId === null ? { gameId } : null),
  );
}

/** Its guard is why a pool is credited once. */
export function settleSitAndGoTable(
  current: StoredSitAndGoTable,
  winnerId: string,
): Promise<StoredSitAndGoTable | null> {
  return store.updateActive("settle", current, {
    status: "completed",
    winnerId,
    settledAt: new Date().toISOString(),
  });
}

/** Version-guarded, so it cancels at most once. The caller refunds the fees only when this returns a row. */
export function cancelStaleSitAndGoTable(
  tableId: string,
  expectedVersion: number,
): Promise<StoredSitAndGoTable | null> {
  return store.transition(
    "cancel",
    tableId,
    { name: "cancel_stale_sit_and_go_table", args: { p_expected_version: expectedVersion } },
    (table) => (table.status === "active" && table.version === expectedVersion ? { status: "cancelled" } : null),
  );
}
