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
import { creditGoldByProfile, getPublicProfilesByIds } from "./profile-store";

/**
 * Lists waiting heads-up, cribbage and Sit & Go tables and lets an admin cancel one; nothing sweeps a waiting
 * table automatically.
 */

export type PvpTableKind = "heads-up" | "cribbage" | "sit-and-go";

export interface WaitingPvpTableView {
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

export interface CancelWaitingTableResult {
  cancelledSeats: number;
  refunded: number;
  refundFailures: number;
}

/** Refunds through the same guarded leave a player's click uses. Throws when the table is gone or already dealt. */
export async function cancelWaitingPvpTable(kind: PvpTableKind, tableId: string): Promise<CancelWaitingTableResult> {
  if (kind === "heads-up") {
    const table = await getHeadsUpTableById(tableId);
    if (!table || table.status !== "waiting") throw new Error("That table is no longer waiting.");
    const seats = await getHeadsUpSeats(tableId);
    if (seats.length === 0) {
      return refundSeats([{ playerId: table.hostId }], () => cancelEmptyHeadsUpTable(tableId, table.hostId), table.stake);
    }
    return refundSeats(seats, (playerId) => leaveHeadsUpTable(tableId, playerId), table.stake);
  }
  if (kind === "cribbage") {
    const table = await getCribbageTableById(tableId);
    if (!table || table.status !== "waiting") throw new Error("That table is no longer waiting.");
    const seats = await getCribbageSeats(tableId);
    if (seats.length === 0) {
      return refundSeats([{ playerId: table.hostId }], () => cancelEmptyCribbageTable(tableId, table.hostId), table.stake);
    }
    return refundSeats(seats, (playerId) => leaveCribbageTable(tableId, playerId), table.stake);
  }
  const table = await getSitAndGoTableById(tableId);
  if (!table || table.status !== "waiting") throw new Error("That table is no longer waiting.");
  const seats = await getSitAndGoSeats(tableId);
  if (seats.length === 0) {
    return refundSeats([{ playerId: table.hostId }], () => cancelEmptySitAndGoTable(tableId, table.hostId), table.entryFee);
  }
  return refundSeats(seats, (playerId) => leaveSitAndGoTable(tableId, playerId), table.entryFee);
}

/**
 * The seat is already gone by now, so a failed credit cannot be rolled back. refundFailures shows it to the admin,
 * and the log has enough to credit the player by hand.
 */
async function refundSeats(
  seats: { playerId: string }[],
  leave: (playerId: string) => Promise<unknown>,
  stake: number,
): Promise<CancelWaitingTableResult> {
  let cancelledSeats = 0;
  let refunded = 0;
  let refundFailures = 0;
  for (const seat of seats) {
    const left = await leave(seat.playerId);
    if (!left) continue;
    cancelledSeats += 1;
    try {
      await creditGoldByProfile(seat.playerId, stake);
      refunded += stake;
    } catch (error) {
      refundFailures += 1;
      console.error("admin.pvp_table_cancel_refund_failed", { playerId: seat.playerId, stake, error });
    }
  }
  // Every leave lost its race: report it, or it would look like an empty success.
  if (cancelledSeats === 0) throw new Error("That table changed before it could be cancelled -- refresh and try again.");
  return { cancelledSeats, refunded, refundFailures };
}
