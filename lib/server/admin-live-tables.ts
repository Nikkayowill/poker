import "server-only";
import { randomUUID } from "crypto";
import {
  cancelEmptyHeadsUpTable,
  getHeadsUpSeats,
  getHeadsUpTableById,
  getOpenHeadsUpTables,
  leaveHeadsUpTable,
} from "./heads-up-store";
import {
  cancelEmptyCribbageTable,
  CRIBBAGE_MAX_SEATS,
  getCribbageSeats,
  getCribbageTableById,
  getOpenCribbageTables,
  leaveCribbageTable,
} from "./cribbage-table-store";
import {
  cancelEmptySitAndGoTable,
  getSitAndGoSeats,
  getSitAndGoTableById,
  getOpenSitAndGoTables,
  leaveSitAndGoTable,
  SIT_AND_GO_SEATS,
} from "./sit-and-go-store";
import { payOwedGold } from "./gold-moves";
import { getPublicProfilesByIds } from "./profile-store";

/**
 * Lists waiting heads-up, cribbage and Sit & Go tables and lets an admin cancel one; nothing sweeps a waiting
 * table automatically.
 */

type PvpTableKind = "heads-up" | "cribbage" | "sit-and-go";

interface WaitingPvpTableView {
  kind: PvpTableKind;
  id: string;
  hostId: string;
  hostName: string;
  stake: number;
  label: string;
  seatedCount: number;
  capacity: number;
  createdAt: string;
}

export async function listWaitingPvpTables(): Promise<WaitingPvpTableView[]> {
  const [headsUp, cribbage, sitAndGo] = await Promise.all([
    getOpenHeadsUpTables(),
    getOpenCribbageTables(),
    getOpenSitAndGoTables(),
  ]);

  const hostIds = [...headsUp, ...cribbage, ...sitAndGo].map((table) => table.hostId);
  const profiles = await getPublicProfilesByIds(hostIds);
  const nameOf = (id: string) => profiles.get(id)?.displayName ?? "Player";

  const rows = await Promise.all([
    ...headsUp.map(async (table): Promise<WaitingPvpTableView> => ({
      kind: "heads-up",
      id: table.id,
      hostId: table.hostId,
      hostName: nameOf(table.hostId),
      stake: table.stake,
      label: `Heads-Up · ${table.tier}`,
      seatedCount: (await getHeadsUpSeats(table.id)).length,
      capacity: 2,
      createdAt: table.createdAt,
    })),
    ...cribbage.map(async (table): Promise<WaitingPvpTableView> => ({
      kind: "cribbage",
      id: table.id,
      hostId: table.hostId,
      hostName: nameOf(table.hostId),
      stake: table.stake,
      label: "Cribbage",
      seatedCount: (await getCribbageSeats(table.id)).length,
      capacity: CRIBBAGE_MAX_SEATS,
      createdAt: table.createdAt,
    })),
    ...sitAndGo.map(async (table): Promise<WaitingPvpTableView> => ({
      kind: "sit-and-go",
      id: table.id,
      hostId: table.hostId,
      hostName: nameOf(table.hostId),
      stake: table.entryFee,
      label: `Sit & Go · ${table.tier}`,
      seatedCount: (await getSitAndGoSeats(table.id)).length,
      capacity: SIT_AND_GO_SEATS,
      createdAt: table.createdAt,
    })),
  ]);

  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

interface CancelWaitingTableResult {
  cancelledSeats: number;
  refunded: number;
  refundFailures: number;
}

/** Refunds through the same guarded leave a player's click uses. Throws when the table is gone or already dealt. */
export async function cancelWaitingPvpTable(kind: PvpTableKind, tableId: string): Promise<CancelWaitingTableResult> {
  if (kind === "heads-up") {
    const table = await getHeadsUpTableById(tableId);
    if (table?.status !== "waiting") throw new Error(NOT_WAITING);
    const seats = await getHeadsUpSeats(tableId);
    if (seats.length === 0) return closeUnseated(cancelEmptyHeadsUpTable(tableId, table.hostId));
    return refundSeats(seats, (playerId) => leaveHeadsUpTable(tableId, playerId), table.stake);
  }
  if (kind === "cribbage") {
    const table = await getCribbageTableById(tableId);
    if (table?.status !== "waiting") throw new Error(NOT_WAITING);
    const seats = await getCribbageSeats(tableId);
    if (seats.length === 0) return closeUnseated(cancelEmptyCribbageTable(tableId, table.hostId));
    return refundSeats(seats, (playerId) => leaveCribbageTable(tableId, playerId), table.stake);
  }
  const table = await getSitAndGoTableById(tableId);
  if (table?.status !== "waiting") throw new Error(NOT_WAITING);
  const seats = await getSitAndGoSeats(tableId);
  if (seats.length === 0) return closeUnseated(cancelEmptySitAndGoTable(tableId, table.hostId));
  return refundSeats(seats, (playerId) => leaveSitAndGoTable(tableId, playerId), table.entryFee);
}

const NOT_WAITING = "That table is no longer waiting.";
// Every write lost its race: report it, or it would look like an empty success.
const CHANGED = "That table changed before it could be cancelled -- refresh and try again.";

/**
 * A stake is only kept once its seat is taken, so a host with no seat already has theirs back, or gets it from the
 * reconcile sweep. Paying it here too would hand out free Gold.
 */
async function closeUnseated(closing: Promise<unknown>): Promise<CancelWaitingTableResult> {
  if (!(await closing)) throw new Error(CHANGED);
  return { cancelledSeats: 0, refunded: 0, refundFailures: 0 };
}

/**
 * The seat is already gone by now, so a failed credit cannot be rolled back. refundFailures shows it to the admin,
 * and the log has enough to credit the player by hand.
 */
async function refundSeats(
  seats: { playerId: string }[],
  leave: (playerId: string) => Promise<object | null>,
  stake: number,
): Promise<CancelWaitingTableResult> {
  let cancelledSeats = 0;
  let refunded = 0;
  let refundFailures = 0;
  for (const seat of seats) {
    const left = await leave(seat.playerId);
    if (!left) continue;
    cancelledSeats += 1;
    // The stake's own id where the seat has one, so the reconcile sweep can't refund it a second time.
    const stakeKey = "stakeCorrelationId" in left && typeof left.stakeCorrelationId === "string" ? left.stakeCorrelationId : null;
    const key = stakeKey ?? `admin_cancel_refund:${randomUUID()}`;
    const paid = await payOwedGold(seat.playerId, stake, key, "admin_cancel_refund");
    if (paid === null) refundFailures += 1;
    else refunded += stake;
  }
  if (cancelledSeats === 0) throw new Error(CHANGED);
  return { cancelledSeats, refunded, refundFailures };
}
