import "server-only";
import type { StakesTier } from "@/lib/game/tiers";
import { seatedTableStore } from "./seated-tables";

/** Heads-up tables: the lobby and escrow around a two-player poker game. */

export interface StoredHeadsUpTable {
  id: string;
  hostId: string;
  tier: StakesTier;
  stake: number;
  status: "waiting" | "active" | "completed" | "cancelled";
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
  readonly name = "HeadsUpTableNotJoinable";
}

declare global {
  var __riverRoomHeadsUpTables: Map<string, StoredHeadsUpTable> | undefined;
  var __riverRoomHeadsUpSeats: Map<string, HeadsUpSeatRow[]> | undefined;
}

const memoryTables = (globalThis.__riverRoomHeadsUpTables ??= new Map());
const memorySeats = (globalThis.__riverRoomHeadsUpSeats ??= new Map());

const store = seatedTableStore<StoredHeadsUpTable, HeadsUpSeatRow>({
  tables: "heads_up_tables",
  players: "heads_up_table_players",
  rpc: { claim: "claim_heads_up_seat", leave: "leave_heads_up_table", cancelEmpty: "cancel_empty_heads_up_table" },
  noun: "heads-up table",
  columns: [
    "id", "host_id", "tier", "stake", "status", "version", "invitee_id", "game_id", "winner_id",
    "created_at", "started_at", "settled_at",
  ],
  playerColumns: ["seat", "player_id", "token", "joined_at", "stake_correlation_id"],
  numbers: ["stake", "version", "seat"],
  capacity: 2,
  alreadySeated: "You are already seated at that table.",
  NotJoinable: HeadsUpTableNotJoinable,
  refuseSeat: (table, playerId) =>
    table.inviteeId !== null && table.inviteeId !== playerId && table.hostId !== playerId
      ? "This table is reserved for someone else."
      : null,
  memory: { tables: memoryTables, players: memorySeats },
});

/** Test seam only: the memory branch is process-global, so suites must not let tables leak into each other. */
export const __resetHeadsUpTablesForTest = store.resetForTest;

export function __backdateHeadsUpTableStartForTest(tableId: string, startedAt: string): void {
  const table = memoryTables.get(tableId);
  if (table) memoryTables.set(tableId, { ...table, startedAt });
}

export const getHeadsUpTableById = store.getById;
export const getHeadsUpSeats = store.getPlayers;
export const cancelEmptyHeadsUpTable = store.cancelEmpty;
export const leaveHeadsUpTable = store.leave;

export function getHeadsUpTableByGameId(gameId: string): Promise<StoredHeadsUpTable | null> {
  return store.findOne([["eq", "game_id", gameId]]);
}

/**
 * Active tables decided or double-forfeited without being settled. The ordinary stale sweep only sees games still
 * "playing".
 */
export function getStaleActiveHeadsUpTables(cutoffIso: string, limit: number): Promise<StoredHeadsUpTable[]> {
  return store.list({
    filters: [["eq", "status", "active"], ["notNull", "game_id"], ["lt", "started_at", cutoffIso]],
    orderBy: "started_at",
    ascending: true,
    limit,
  });
}

export function getHeadsUpTablesInvitingPlayer(playerId: string): Promise<StoredHeadsUpTable[]> {
  return store.list({
    filters: [["eq", "status", "waiting"], ["eq", "invitee_id", playerId]],
    orderBy: "created_at",
    ascending: false,
  });
}

export async function getActiveHeadsUpTableFor(playerId: string): Promise<StoredHeadsUpTable | null> {
  return (await store.listFor(playerId, [["in", "status", ["waiting", "active"]]]))[0] ?? null;
}

/** The longest-waiting table anyone may join at these stakes. */
export async function findOpenHeadsUpTable(tier: StakesTier, callerId: string): Promise<StoredHeadsUpTable | null> {
  const [oldest] = await store.list({
    filters: [["eq", "status", "waiting"], ["eq", "tier", tier], ["null", "invitee_id"], ["neq", "host_id", callerId]],
    orderBy: "created_at",
    ascending: true,
    limit: 1,
  });
  return oldest ?? null;
}

export function getOpenHeadsUpTables(): Promise<StoredHeadsUpTable[]> {
  return store.list({ filters: [["eq", "status", "waiting"]], orderBy: "created_at", ascending: true, limit: 100 });
}

export function createHeadsUpTableRow(
  hostId: string,
  tier: StakesTier,
  stake: number,
  inviteeId: string | null,
): Promise<StoredHeadsUpTable> {
  return store.create({ hostId, tier, stake, inviteeId, gameId: null });
}

export function claimHeadsUpSeat(tableId: string, playerId: string, token: string, stakeCorrelationId: string) {
  return store.claimSeat(tableId, playerId, { token, stakeCorrelationId });
}

/**
 * The one transition out of 'waiting'. Checks the exact players and tokens in seat order, not just the count, in
 * case a seat changed hands since the game was built.
 */
export function dealHeadsUpTable(input: {
  tableId: string;
  seats: HeadsUpSeatRow[];
  gameId: string;
}): Promise<StoredHeadsUpTable | null> {
  const { tableId, seats, gameId } = input;
  return store.transition(
    "start",
    tableId,
    {
      name: "deal_heads_up_table",
      args: {
        p_game_id: gameId,
        p_player_ids: seats.map((seat) => seat.playerId),
        p_tokens: seats.map((seat) => seat.token),
      },
    },
    (table, seated) => {
      const matches = seated.length === 2
        && seated.every((seat, i) => seat.playerId === seats[i]?.playerId && seat.token === seats[i]?.token);
      if (table.status !== "waiting" || !matches) return null;
      return { status: "active", gameId, startedAt: new Date().toISOString() };
    },
  );
}

export function settleHeadsUpTable(current: StoredHeadsUpTable, winnerId: string): Promise<StoredHeadsUpTable | null> {
  return store.transition(
    "settle",
    current.id,
    { name: "settle_heads_up_table", args: { p_expected_version: current.version, p_winner_id: winnerId } },
    (table) =>
      table.status === "active" && table.version === current.version
        ? { status: "completed", winnerId, settledAt: new Date().toISOString() }
        : null,
  );
}

/** Refunds nobody by itself: the caller refunds each seat's original fee, and only when this returns a row. */
export function cancelStaleHeadsUpTable(current: StoredHeadsUpTable): Promise<StoredHeadsUpTable | null> {
  return store.transition(
    "cancel",
    current.id,
    { name: "cancel_stale_heads_up_table", args: { p_expected_version: current.version } },
    (table) => (table.status === "active" && table.version === current.version ? { status: "cancelled" } : null),
  );
}
