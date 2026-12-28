import "server-only";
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
import { cribbageSeatRefundId } from "./cribbage-service";
import { headsUpSeatRefundId } from "./heads-up-service";
import { creditGoldByProfileLedgered, getPublicProfilesByIds } from "./profile-store";
import { sitAndGoSeatRefundId } from "./sit-and-go-service";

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

const NOT_WAITING = "That table is no longer waiting.";
// Every write lost its race: report it, or it would look like an empty success.
const CHANGED = "That table changed before it could be cancelled -- refresh and try again.";

/** Refunds through the same guarded leave a player's click uses. Throws when the table is gone or already dealt. */
export async function cancelWaitingPvpTable(kind: PvpTableKind, tableId: string): Promise<CancelWaitingTableResult> {
  if (kind === "heads-up") {
    const table = await getHeadsUpTableById(tableId);
    if (table?.status !== "waiting") throw new Error(NOT_WAITING);
    const seats = await getHeadsUpSeats(tableId);
    if (seats.length === 0) return closeUnseated(cancelEmptyHeadsUpTable(tableId, table.hostId));
    return refundSeats(seats, table.stake, (id) => leaveHeadsUpTable(tableId, id), (seat) => headsUpSeatRefundId(tableId, seat));
  }
  if (kind === "cribbage") {
    const table = await getCribbageTableById(tableId);
    if (table?.status !== "waiting") throw new Error(NOT_WAITING);
    const seats = await getCribbageSeats(tableId);
    if (seats.length === 0) return closeUnseated(cancelEmptyCribbageTable(tableId, table.hostId));
    return refundSeats(seats, table.stake, (id) => leaveCribbageTable(tableId, id), (seat) => cribbageSeatRefundId(tableId, seat));
  }
  const table = await getSitAndGoTableById(tableId);
  if (table?.status !== "waiting") throw new Error(NOT_WAITING);
  const seats = await getSitAndGoSeats(tableId);
  if (seats.length === 0) return closeUnseated(cancelEmptySitAndGoTable(tableId, table.hostId));
  return refundSeats(seats, table.entryFee, (id) => leaveSitAndGoTable(tableId, id), (seat) => sitAndGoSeatRefundId(tableId, seat));
}

/**
 * Pays nothing. A stake is only confirmed once its seat is taken, so a host with no seat was refunded when the seat
 * failed, or the reconcile sweep does it.
 */
async function closeUnseated(closing: Promise<boolean>): Promise<CancelWaitingTableResult> {
  if (!(await closing)) throw new Error(CHANGED);
  return { cancelledSeats: 0, refunded: 0, refundFailures: 0 };
}

/**
 * Each refund goes against the stake's own ledger id, so neither a retry nor the reconcile sweep can pay it twice.
 * The seat is already gone by then, so a refund that keeps failing cannot be rolled back: refundFailures shows it
 * to the admin, and the log has enough to credit the player by hand.
 */
async function refundSeats<Seat extends { playerId: string }>(
  seats: Seat[],
  stake: number,
  leave: (playerId: string) => Promise<Seat | null>,
  refundId: (seat: Seat) => string | Promise<string>,
): Promise<CancelWaitingTableResult> {
  let cancelledSeats = 0;
  let refunded = 0;
  let refundFailures = 0;
  for (const seat of seats) {
    const left = await leave(seat.playerId);
    if (!left) continue;
    cancelledSeats += 1;
    try {
      refunded += await refundWithRetries(left.playerId, stake, () => refundId(left));
    } catch (error) {
      refundFailures += 1;
      console.error("admin.pvp_table_cancel_refund_failed", { playerId: seat.playerId, stake, error });
    }
  }
  if (cancelledSeats === 0) throw new Error(CHANGED);
  return { cancelledSeats, refunded, refundFailures };
}

const REFUND_ATTEMPTS = 3;

/** The Gold handed back: 0 when the stake had already been refunded. */
async function refundWithRetries(playerId: string, stake: number, refundId: () => string | Promise<string>): Promise<number> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const paid = await creditGoldByProfileLedgered(playerId, stake, await refundId(), "admin_cancel_refund");
      if (!paid.success) throw new Error("Profile not found.");
      return paid.alreadyApplied ? 0 : stake;
    } catch (error) {
      if (attempt === REFUND_ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
    }
  }
}
