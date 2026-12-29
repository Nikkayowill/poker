import "server-only";
import { randomInt, randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { CRIBBAGE_GAME, cribbagePayouts } from "@/lib/cribbage/engine";
import type { CribbageSeat, CribbageSnapshot, CribbageState } from "@/lib/cribbage/engine";
import { MIN_DUEL_STAKE } from "@/lib/pvp/match-contract";
import type { PlayerProfile } from "@/lib/profile/types";
import { applyAchievementEvent } from "./achievement-store";
import { ArcadeRequestError, toArcadeErrorResponse } from "./arcade-request";
import { publicIdentity } from "./leaderboard-identity";
import { recordMultiWayResult } from "./leaderboard-store";
import {
  advanceCribbageTable,
  cancelEmptyCribbageTable,
  claimCribbageSeat,
  createCribbageTableRow,
  CRIBBAGE_MAX_SEATS,
  dealCribbageTable,
  getActiveCribbageTableFor,
  getCribbageSeats,
  getCribbageTableById,
  getOpenCribbageTables,
  getRecentlyCompletedCribbageTableFor,
  getSeatCountsForTables,
  leaveCribbageTable as leaveCribbageTableRow,
  CribbageTableNotJoinable,
  type CribbageSeatRow,
  type StoredCribbageTable,
} from "./cribbage-table-store";
import { applyMissionEvent } from "./mission-store";
import {
  confirmGoldDebitLedgered,
  creditGoldByProfileLedgered,
  ensureProfile,
  findStakeToRefund,
  getPublicProfilesByIds,
  spendGoldByProfileLedgered,
} from "./profile-store";
import { awardWager } from "./progression-store";

/**
 * Money rules, all of which conserve Gold. 1: a stake leaves the wallet before the seat it pays for exists, and
 * any later failure refunds it. 2: pay only after the version-guarded settle returns a row. 3: one credit per seat
 * of what cribbagePayouts says, never a second debit. 4: a pre-deal leave refunds once, through a guarded write.
 */

export class CribbageRequestError extends ArcadeRequestError<never> {
  readonly name = "CribbageRequestError";
}

const MIN_SEATS_TO_START = 3;
const MAX_SEATS = CRIBBAGE_MAX_SEATS;

export interface CribbagePlayerView {
  profileId: string;
  seat: CribbageSeat;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  accent: string;
}

export interface CribbageTableView {
  id: string;
  status: "waiting" | "active" | "completed" | "cancelled";
  version: number;
  stake: number;
  pot: number;
  hostId: string;
  minSeatsToStart: number;
  maxSeats: number;
  yourSeat: CribbageSeat | null;
  isHost: boolean;
  canStart: boolean;
  players: CribbagePlayerView[];
  /** Null while playing, and on a table that ended on a forfeit. */
  winnerId: string | null;
  forfeitedIds: string[];
  /** What settling credited the READER, once completed. Null before then. */
  yourPayout: number | null;
  /** The game's own redacted view, for this reader. Null before the table has dealt. */
  state: CribbageSnapshot | null;
}

export interface CribbageOpenTableView {
  id: string;
  hostName: string;
  stake: number;
  seatedCount: number;
  maxSeats: number;
  createdAt: string;
  mine: boolean;
}

async function playerViews(seats: CribbageSeatRow[]): Promise<CribbagePlayerView[]> {
  if (seats.length === 0) return [];
  const profiles = await getPublicProfilesByIds(seats.map((s) => s.playerId));
  return seats.map((s) => ({ profileId: s.playerId, seat: s.seat, ...publicIdentity(profiles.get(s.playerId)) }));
}

function seatOf(seats: CribbageSeatRow[], profileId: string): CribbageSeat | null {
  return seats.find((s) => s.playerId === profileId)?.seat ?? null;
}

function playerAt(seats: CribbageSeatRow[], seat: CribbageSeat): string | null {
  return seats.find((s) => s.seat === seat)?.playerId ?? null;
}

/** Each seat's credit for a finished state, or null while it is still going. */
function payoutsFor(state: CribbageState, stake: number): number[] | null {
  const outcome = CRIBBAGE_GAME.result(state);
  return outcome ? cribbagePayouts(outcome, state.playerCount, stake) : null;
}

function settlementOf(state: CribbageState, seats: CribbageSeatRow[]): { winnerId: string | null } | null {
  const outcome = CRIBBAGE_GAME.result(state);
  if (!outcome) return null;
  if (outcome.winner === null) return { winnerId: null };
  const winnerId = playerAt(seats, outcome.winner);
  return winnerId ? { winnerId } : null;
}

async function tableView(
  table: StoredCribbageTable,
  seats: CribbageSeatRow[],
  readerId: string,
  now: number,
): Promise<CribbageTableView> {
  const yourSeat = seatOf(seats, readerId);
  const players = await playerViews(seats);
  const outcome = table.status === "completed" && table.state ? CRIBBAGE_GAME.result(table.state) : null;
  const payouts = table.status === "completed" && table.state ? payoutsFor(table.state, table.stake) : null;
  return {
    id: table.id,
    status: table.status,
    version: table.version,
    stake: table.stake,
    pot: table.stake * seats.length,
    hostId: table.hostId,
    minSeatsToStart: MIN_SEATS_TO_START,
    maxSeats: MAX_SEATS,
    yourSeat,
    isHost: table.hostId === readerId,
    canStart: table.status === "waiting" && table.hostId === readerId && seats.length >= MIN_SEATS_TO_START,
    players,
    winnerId: table.winnerId,
    forfeitedIds: (outcome?.forfeited ?? []).flatMap((seat) => playerAt(seats, seat) ?? []),
    yourPayout: payouts && yourSeat !== null ? payouts[yourSeat] ?? 0 : null,
    state: table.state ? CRIBBAGE_GAME.snapshot(table.state, yourSeat, now) : null,
  };
}

/** Rule 3. Never throws: the table is already settled, so a failed credit is logged. */
async function payOutTable(table: StoredCribbageTable, seats: CribbageSeatRow[]): Promise<void> {
  const payouts = table.state ? payoutsFor(table.state, table.stake) : null;
  if (!payouts) return;

  // Independent profiles, no ordering between them, so run concurrently.
  await Promise.all(seats.map(async (seat) => {
    const amount = payouts[seat.seat] ?? 0;
    if (amount <= 0) return;
    const correlationId = `cribbage_payout:${table.id}:${seat.seat}`;
    try {
      const credited = await creditGoldByProfileLedgered(seat.playerId, amount, correlationId, "cribbage_payout");
      if (!credited.success) throw new Error("No such profile.");
    } catch (error) {
      console.error("cribbage.payout_credit_failed", {
        tableId: table.id,
        profileId: seat.playerId,
        amount,
        correlationId,
        error,
      });
    }
  }));

  if (!table.winnerId) return;

  await applyMissionEvent(table.winnerId, { kind: "cribbage_won" });
  await applyAchievementEvent(table.winnerId, { kind: "cribbage_won" });
  await recordMultiWayResult("cribbage", seats.map((seat) => seat.playerId), table.winnerId);
}

async function settleIfFinished(
  table: StoredCribbageTable,
  seats: CribbageSeatRow[],
): Promise<StoredCribbageTable> {
  if (table.status !== "active" || !table.state) return table;
  const settle = settlementOf(table.state, seats);
  if (!settle) return table;

  const settled = await advanceCribbageTable(table, table.state, settle);
  // Rule 2: a lost race did not happen, so it does not pay. Whoever won that
  // race is settling and paying this same table right now.
  if (!settled) return (await getCribbageTableById(table.id)) ?? table;

  await payOutTable(settled, seats);
  return settled;
}

async function tickAndSettle(
  table: StoredCribbageTable,
  seats: CribbageSeatRow[],
): Promise<StoredCribbageTable> {
  if (table.status !== "active" || !table.state) return table;

  const ticked = CRIBBAGE_GAME.tick?.(table.state, Date.now()) ?? null;
  if (ticked === null) return settleIfFinished(table, seats);

  const settle = settlementOf(ticked, seats);
  const advanced = await advanceCribbageTable(table, ticked, settle);
  // Rule 2: a lost race did not happen. Whoever won it wrote this same clock.
  if (!advanced) return settleIfFinished((await getCribbageTableById(table.id)) ?? table, seats);
  if (settle) {
    await payOutTable(advanced, seats);
    return advanced;
  }
  return settleIfFinished(advanced, seats);
}

async function dealTableIfReady(
  tableId: string,
  actorId: string,
  requireHost: boolean,
  minSeats: number,
): Promise<StoredCribbageTable | null> {
  const seats = await getCribbageSeats(tableId);
  if (seats.length < minSeats) return null;

  const state = CRIBBAGE_GAME.createState(randomInt(0, 2 ** 31 - 1), Date.now(), seats.length);
  const dealt = await dealCribbageTable({ tableId, actorId, requireHost, expectedSeats: seats.length, state });
  if (!dealt) return null;

  await confirmStakesInPlay(tableId, seats);
  await Promise.all(seats.map((seat) => awardWager(seat.playerId, null, dealt.stake)));

  return dealt;
}

/** Names the table, because a cribbage seat row has nowhere to keep its stake's ledger id. */
const stakePrefix = (tableId: string) => `cribbage_stake:${tableId}:`;

/**
 * Confirms every dealt stake again, so a confirm that failed at open or join can't let the reconcile cron refund
 * Gold that is now in the pot. Never throws: the table is already dealt.
 */
async function confirmStakesInPlay(tableId: string, seats: CribbageSeatRow[]): Promise<void> {
  await Promise.all(seats.map(async (seat) => {
    try {
      const stakeId = await findStakeToRefund(seat.playerId, stakePrefix(tableId));
      if (stakeId) await confirmGoldDebitLedgered(stakeId);
    } catch (error) {
      console.error("cribbage.deal_confirm_failed", { tableId, profileId: seat.playerId, error });
    }
  }));
}

/**
 * The ledger id of the stake behind a seat just left, so this app and the reconcile cron can never both refund it.
 * A seat with no such entry gets a fixed id.
 */
export async function cribbageSeatRefundId(tableId: string, seat: CribbageSeatRow): Promise<string> {
  return (await findStakeToRefund(seat.playerId, stakePrefix(tableId)))
    ?? `cribbage_seat_refund:${tableId}:${seat.playerId}:${seat.joinedAt}`;
}

/** Rule 1: the stake leaves before the table row exists, and a failure after that refunds. */
export async function openCribbageTable(
  token: string,
  stake: number,
): Promise<{ table: CribbageTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  if (!Number.isInteger(stake) || stake < MIN_DUEL_STAKE) {
    throw new CribbageRequestError(`Wager at least ${MIN_DUEL_STAKE.toLocaleString()} Gold to open a table.`, 400);
  }
  if (await getActiveCribbageTableFor(profile.id)) {
    throw new CribbageRequestError("You are already at a cribbage table.", 409);
  }

  // Ledgered: a table can wait for seats a while, and the reconcile cron can only refund a crash it has a ledger
  // row for.
  const tableId = randomUUID();
  const stakeCorrelationId = `${stakePrefix(tableId)}${randomUUID()}`;
  const debited = await spendGoldByProfileLedgered(profile.id, stake, stakeCorrelationId, "cribbage_open");
  if (!debited.success) {
    throw new CribbageRequestError(`You need ${stake.toLocaleString()} Gold to stake this table.`, 400);
  }

  let table: StoredCribbageTable | null = null;
  try {
    table = await createCribbageTableRow(profile.id, stake, tableId);
    await claimCribbageSeat(table.id, profile.id);
  } catch (error) {
    await creditGoldByProfileLedgered(profile.id, stake, stakeCorrelationId, "cribbage_open_refund").catch(
      (refundError) => {
        console.error("cribbage.open_refund_failed", { profileId: profile.id, stake, error: refundError });
      },
    );
    // The table row may have persisted without its host. Nobody could ever start or leave it, so clear it.
    if (table) await cancelEmptyCribbageTable(table.id, profile.id).catch(() => null);
    if (error instanceof CribbageTableNotJoinable) throw new CribbageRequestError(error.message, 409);
    throw error;
  }

  await confirmGoldDebitLedgered(stakeCorrelationId).catch((confirmError) => {
    console.error("cribbage.open_confirm_failed", { profileId: profile.id, stakeCorrelationId, error: confirmError });
  });

  const seats = await getCribbageSeats(table.id);
  return {
    table: await tableView(table, seats, profile.id, Date.now()),
    profile: { ...profile, goldBalance: debited.goldBalance },
  };
}

export async function listOpenCribbageTables(
  token: string,
): Promise<{ tables: CribbageOpenTableView[]; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const tables = await getOpenCribbageTables();
  if (tables.length === 0) return { tables: [], profile };

  const hostIds = [...new Set(tables.map((t) => t.hostId))];
  const [profiles, seatCounts] = await Promise.all([
    getPublicProfilesByIds(hostIds),
    getSeatCountsForTables(tables.map((t) => t.id)),
  ]);

  return {
    tables: tables.map((t) => ({
      id: t.id,
      hostName: profiles.get(t.hostId)?.displayName ?? "Player",
      stake: t.stake,
      seatedCount: seatCounts.get(t.id) ?? 0,
      maxSeats: MAX_SEATS,
      createdAt: t.createdAt,
      mine: t.hostId === profile.id,
    })),
    profile,
  };
}

/** The caller's own live (waiting or active) table, or null. */
export async function readMyCribbageTable(
  token: string,
): Promise<{ table: CribbageTableView | null; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getActiveCribbageTableFor(profile.id);
  if (!table) {
    const recent = await getRecentlyCompletedCribbageTableFor(profile.id);
    if (!recent) return { table: null, profile };
    const recentSeats = await getCribbageSeats(recent.id);
    return { table: await tableView(recent, recentSeats, profile.id, Date.now()), profile };
  }

  const seats = await getCribbageSeats(table.id);
  const live = await tickAndSettle(table, seats);

  return { table: await tableView(live, seats, profile.id, Date.now()), profile };
}

/** A specific table by id. 403 unless the reader is seated at it. */
export async function readCribbageTableById(
  token: string,
  tableId: string,
): Promise<{ table: CribbageTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getCribbageTableById(tableId);
  if (!table) throw new CribbageRequestError("No such table.", 404);

  const seats = await getCribbageSeats(tableId);
  if (seatOf(seats, profile.id) === null) throw new CribbageRequestError("That is not your table.", 403);

  const live = await tickAndSettle(table, seats);
  return { table: await tableView(live, seats, profile.id, Date.now()), profile };
}

export async function joinCribbageTable(
  token: string,
  tableId: string,
): Promise<{ table: CribbageTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getCribbageTableById(tableId);
  if (!table) throw new CribbageRequestError("No such table.", 404);
  if (await getActiveCribbageTableFor(profile.id)) {
    throw new CribbageRequestError("You are already at a cribbage table.", 409);
  }

  const stakeCorrelationId = `${stakePrefix(tableId)}${randomUUID()}`;
  const debited = await spendGoldByProfileLedgered(profile.id, table.stake, stakeCorrelationId, "cribbage_join");
  if (!debited.success) {
    throw new CribbageRequestError(`You need ${table.stake.toLocaleString()} Gold to join this table.`, 400);
  }

  try {
    await claimCribbageSeat(tableId, profile.id);
  } catch (error) {
    await creditGoldByProfileLedgered(profile.id, table.stake, stakeCorrelationId, "cribbage_join_refund").catch(
      (refundError) => {
        console.error("cribbage.join_refund_failed", { tableId, profileId: profile.id, stake: table.stake, error: refundError });
      },
    );
    if (error instanceof CribbageTableNotJoinable) throw new CribbageRequestError(error.message, 409);
    throw error;
  }

  await confirmGoldDebitLedgered(stakeCorrelationId).catch((confirmError) => {
    console.error("cribbage.join_confirm_failed", { profileId: profile.id, stakeCorrelationId, error: confirmError });
  });

  const dealt = await dealTableIfReady(tableId, profile.id, false, MAX_SEATS);
  const current = dealt ?? (await getCribbageTableById(tableId)) ?? table;
  const seats = await getCribbageSeats(tableId);
  return {
    table: await tableView(current, seats, profile.id, Date.now()),
    profile: { ...profile, goldBalance: debited.goldBalance },
  };
}

export async function startCribbageTableAsHost(
  token: string,
  tableId: string,
): Promise<{ table: CribbageTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getCribbageTableById(tableId);
  if (!table) throw new CribbageRequestError("No such table.", 404);
  if (table.hostId !== profile.id) throw new CribbageRequestError("Only the host can start this table.", 403);
  if (table.status !== "waiting") throw new CribbageRequestError("That table has already started.", 409);

  const dealt = await dealTableIfReady(tableId, profile.id, true, MIN_SEATS_TO_START);
  if (!dealt) throw new CribbageRequestError("Not enough players are seated yet — try again.", 409);

  const seats = await getCribbageSeats(tableId);
  return { table: await tableView(dealt, seats, profile.id, Date.now()), profile };
}

export async function leaveCribbageTable(
  token: string,
  tableId: string,
): Promise<{ table: null; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getCribbageTableById(tableId);
  if (!table) throw new CribbageRequestError("No such table.", 404);

  const left = await leaveCribbageTableRow(tableId, profile.id);
  if (!left) throw new CribbageRequestError("You are not seated at that table, or it has already started.", 409);

  // Credited against the stake's own ledger id, so this is a no-op if the reconcile cron already refunded it.
  const refunded = await cribbageSeatRefundId(tableId, left)
    .then((id) => creditGoldByProfileLedgered(profile.id, table.stake, id, "cribbage_leave_refund"))
    .catch((error: unknown) => {
      console.error("cribbage.leave_refund_failed", { tableId, profileId: profile.id, stake: table.stake, error });
      throw error;
    });
  return { table: null, profile: refunded.success ? { ...profile, goldBalance: refunded.goldBalance } : profile };
}

/** `version` pins the move to the state the player was looking at. */
export async function playCribbageMove(
  token: string,
  input: { tableId: string; version: number; move: unknown },
): Promise<{ table: CribbageTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const current = await getCribbageTableById(input.tableId);
  if (!current) throw new CribbageRequestError("No such table.", 404);

  const seats = await getCribbageSeats(input.tableId);
  const seat = seatOf(seats, profile.id);
  if (seat === null) throw new CribbageRequestError("That is not your table.", 403);
  const now = Date.now();

  if (current.status !== "active" || !current.state) {
    throw new CribbageRequestError("That table is not active.", 409, {
      round: (await tableView(current, seats, profile.id, now)) as never,
    });
  }
  if (current.version !== input.version) {
    throw new CribbageRequestError("That table moved on. Here is where it actually stands.", 409, {
      round: (await tableView(current, seats, profile.id, now)) as never,
    });
  }

  const applied = CRIBBAGE_GAME.applyMove(current.state, seat, input.move, now);
  if ("reject" in applied) {
    throw new CribbageRequestError(applied.reject, 409, {
      round: (await tableView(current, seats, profile.id, now)) as never,
    });
  }

  const settle = settlementOf(applied.next, seats);
  const stored = await advanceCribbageTable(current, applied.next, settle);
  if (!stored) {
    const live = (await getCribbageTableById(current.id)) ?? current;
    throw new CribbageRequestError("That table moved on. Here is where it actually stands.", 409, {
      round: (await tableView(live, seats, profile.id, now)) as never,
    });
  }

  // Rule 2: paid only after the guarded write is confirmed.
  if (settle) await payOutTable(stored, seats);
  return { table: await tableView(stored, seats, profile.id, now), profile };
}

/**
 * Resigning ends the whole table: the resigner forfeits the stake and every other seat is refunded plus a share of
 * it.
 */
export async function resignCribbageTable(
  token: string,
  tableId: string,
): Promise<{ table: CribbageTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const current = await getCribbageTableById(tableId);
  if (!current) throw new CribbageRequestError("No such table.", 404);

  const seats = await getCribbageSeats(tableId);
  const seat = seatOf(seats, profile.id);
  if (seat === null) throw new CribbageRequestError("That is not your table.", 403);

  const now = Date.now();
  if (current.status !== "active" || !current.state) {
    return { table: await tableView(current, seats, profile.id, now), profile };
  }

  const next = CRIBBAGE_GAME.resign ? CRIBBAGE_GAME.resign(current.state, seat, now) : current.state;
  const settle = settlementOf(next, seats);

  const stored = await advanceCribbageTable(current, next, settle);
  if (!stored) {
    const live = (await getCribbageTableById(current.id)) ?? current;
    return { table: await tableView(live, seats, profile.id, now), profile };
  }

  if (settle) await payOutTable(stored, seats);
  return { table: await tableView(stored, seats, profile.id, now), profile };
}

export function toCribbageErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That table could not be played.");
}
