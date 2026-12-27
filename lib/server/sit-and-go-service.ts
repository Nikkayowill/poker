import "server-only";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { createTournamentGame, SEAT_COUNT } from "@/lib/game/engine";
import { isStakesTier, TIER_CONFIG, type StakesTier } from "@/lib/game/tiers";
import type { GameState, PlayerAction } from "@/lib/game/types";
import type { PlayerProfile } from "@/lib/profile/types";
import { applyAchievementEvent } from "./achievement-store";
import { ArcadeRequestError, toArcadeErrorResponse } from "./arcade-request";
import { createStoredGame, getStoredGame, updateStoredGame } from "./game-store";
import { recordMultiWayResult } from "./leaderboard-store";
import { applyMissionEvent } from "./mission-store";
import {
  confirmGoldDebitLedgered,
  creditGoldByProfileLedgered,
  ensureProfile,
  getProfileById,
  getPublicProfilesByIds,
  spendStakeLedgered,
} from "./profile-store";
import { awardWager } from "./progression-store";
import {
  cancelEmptySitAndGoTable,
  cancelStaleSitAndGoTable,
  claimSitAndGoSeat,
  createSitAndGoTableRow,
  dealSitAndGoTable,
  getActiveSitAndGoTablesFor,
  getOpenSitAndGoTables,
  getSeatCountsForSitAndGoTables,
  getSitAndGoSeats,
  getSitAndGoTableById,
  getSitAndGoTableByGameId,
  getUndealtActiveSitAndGoTables,
  leaveSitAndGoTable as leaveSitAndGoTableRow,
  settleSitAndGoTable,
  setSitAndGoGameId,
  SitAndGoTableNotJoinable,
  type SitAndGoSeatRow,
  type StoredSitAndGoTable,
} from "./sit-and-go-store";

/**
 * Money rules. 1: an entry fee leaves the wallet before the row it pays for exists, and any later failure refunds
 * it. 2: pay only after the version-guarded settle returns a row. 3: settlement is one credit of the pool, never a
 * second debit. 4: a pre-deal leave refunds once. Dealing takes two steps (flip the table, then create and link
 * the game); a crash between them is caught by sweepUndealtSitAndGoTables.
 */

export class SitAndGoRequestError extends ArcadeRequestError<never> {
  readonly name = "SitAndGoRequestError";
}

export interface SitAndGoTableView {
  id: string;
  status: "waiting" | "active" | "completed" | "cancelled";
  tier: StakesTier;
  entryFee: number;
  prizePool: number;
  hostId: string;
  seatedCount: number;
  maxSeats: number;
  yourSeat: number | null;
  isHost: boolean;
  /** Non-null once dealt -- the client switches to polling /api/games/[gameId] from here. */
  gameId: string | null;
  winnerId: string | null;
}

export interface SitAndGoOpenTableView {
  id: string;
  hostName: string;
  tier: StakesTier;
  entryFee: number;
  seatedCount: number;
  maxSeats: number;
  createdAt: string;
  mine: boolean;
}

function seatOf(seats: SitAndGoSeatRow[], profileId: string): number | null {
  return seats.find((s) => s.playerId === profileId)?.seat ?? null;
}

function tableView(table: StoredSitAndGoTable, seats: SitAndGoSeatRow[], readerId: string): SitAndGoTableView {
  return {
    id: table.id,
    status: table.status,
    tier: table.tier,
    entryFee: table.entryFee,
    prizePool: table.prizePool ?? table.entryFee * seats.length,
    hostId: table.hostId,
    seatedCount: seats.length,
    maxSeats: SEAT_COUNT,
    yourSeat: seatOf(seats, readerId),
    isHost: table.hostId === readerId,
    gameId: table.gameId,
    winnerId: table.winnerId,
  };
}

async function isEliminatedFrom(table: StoredSitAndGoTable, profileId: string): Promise<boolean> {
  if (table.status !== "active" || !table.gameId) return false;
  const game = await getStoredGame(table.gameId);
  const seat = game?.seats.find((s) => s.profileId === profileId);
  return Boolean(seat && seat.stack <= 0 && seat.status === "out");
}

async function activeRegistrationFor(profileId: string): Promise<StoredSitAndGoTable | null> {
  const tables = await getActiveSitAndGoTablesFor(profileId);
  for (const table of tables) {
    if (!(await isEliminatedFrom(table, profileId))) return table;
  }
  return null;
}

/**
 * The entry fee's own ledger id, so this app and the reconcile cron can never both refund it. Seats from before
 * stake ids get a fixed id.
 */
function seatRefundCorrelationId(tableId: string, seat: SitAndGoSeatRow): string {
  return seat.stakeCorrelationId ?? `sit_and_go_seat_refund:${tableId}:${seat.playerId}:${seat.joinedAt}`;
}

/**
 * The correlation id is fixed to the table, so a retry can never pay twice. Never throws: the table is already
 * settled.
 */
async function payPrizePool(table: StoredSitAndGoTable): Promise<PlayerProfile | null> {
  if (!table.winnerId || !table.prizePool) return null;
  try {
    const paid = await creditGoldByProfileLedgered(
      table.winnerId,
      table.prizePool,
      `sit_and_go_payout:${table.id}`,
      "sit_and_go_payout",
    );
    if (!paid.success || paid.alreadyApplied) return null;
    return await getProfileById(table.winnerId);
  } catch (error) {
    console.error("sit_and_go.payout_credit_failed", {
      tableId: table.id,
      winnerId: table.winnerId,
      prizePool: table.prizePool,
      error,
    });
    return null;
  }
}

/** Pays a just-settled table out, then records the win. Never throws. */
async function payOutSitAndGo(
  table: StoredSitAndGoTable,
  seats: SitAndGoSeatRow[],
): Promise<PlayerProfile | null> {
  if (!table.winnerId || !table.prizePool) return null;
  const profile = await payPrizePool(table);

  await applyMissionEvent(table.winnerId, { kind: "sit_and_go_won" });
  await applyAchievementEvent(table.winnerId, { kind: "sit_and_go_won" });
  await recordMultiWayResult("sit-and-go", seats.map((seat) => seat.playerId), table.winnerId);
  return profile;
}

const RETIRE_ACTION: PlayerAction = { type: "leave-seat" };

/**
 * Archive a game that could not be linked: stale sweeps only read "playing" games, so its stacks can never be paid
 * out as cash.
 */
async function retireUnlinkedGame(state: GameState): Promise<void> {
  const retired: GameState = {
    ...state,
    status: "archived",
    version: state.version + 1,
    updatedAt: new Date().toISOString(),
  };
  try {
    await updateStoredGame(retired, RETIRE_ACTION, state.hostToken);
  } catch (error) {
    console.error("sit_and_go.unlinked_game_retire_failed", { gameId: state.id, error });
  }
}

/** The version-guarded cancel makes the refund happen once: whoever loses that race pays nothing. */
async function unwindUndealtSitAndGo(
  table: StoredSitAndGoTable,
  seats: SitAndGoSeatRow[],
): Promise<StoredSitAndGoTable | null> {
  const cancelled = await cancelStaleSitAndGoTable(table.id, table.version);
  if (!cancelled) return getSitAndGoTableById(table.id);

  for (const seat of seats) {
    const correlationId = seatRefundCorrelationId(table.id, seat);
    try {
      await creditGoldByProfileLedgered(seat.playerId, table.entryFee, correlationId, "sit_and_go_deal_failed_refund");
    } catch (error) {
      console.error("sit_and_go.deal_failed_refund_failed", {
        tableId: table.id,
        playerId: seat.playerId,
        correlationId,
        error,
      });
    }
  }
  return cancelled;
}

async function startSitAndGoGame(
  dealt: StoredSitAndGoTable,
  seats: SitAndGoSeatRow[],
): Promise<StoredSitAndGoTable> {
  const profiles = await Promise.all(seats.map((seat) => ensureProfile(seat.token)));
  const game = createTournamentGame(
    seats.map((seat, index) => ({ token: seat.token, profile: profiles[index] })),
    dealt.tier,
  );
  await createStoredGame(game);

  let linked: StoredSitAndGoTable | null;
  try {
    linked = await setSitAndGoGameId(dealt.id, game.id);
  } catch (error) {
    const current = await getSitAndGoTableById(dealt.id);
    if (current?.gameId === game.id) return current;
    await retireUnlinkedGame(game);
    throw error;
  }
  if (linked) return linked;
  await retireUnlinkedGame(game);
  throw new Error("The dealt table no longer accepts a game.");
}

async function dealSitAndGoTableIfReady(tableId: string): Promise<StoredSitAndGoTable | null> {
  const seatCount = (await getSitAndGoSeats(tableId)).length;
  if (seatCount !== SEAT_COUNT) return null;

  // Step 1 flips the table under the exact-seat guard with no game yet: building the game first would orphan it on
  // a lost race.
  const dealt = await dealSitAndGoTable(tableId, seatCount);
  if (!dealt) return null;

  const seats = await getSitAndGoSeats(tableId);

  let started: StoredSitAndGoTable;
  try {
    started = await startSitAndGoGame(dealt, seats);
  } catch (error) {
    console.error("sit_and_go.deal_step_two_failed", { tableId: dealt.id, error });
    return unwindUndealtSitAndGo(dealt, seats).catch((unwindError: unknown) => {
      console.error("sit_and_go.deal_unwind_failed", { tableId: dealt.id, error: unwindError });
      return dealt;
    });
  }

  try {
    // Confirming each fee again means a confirm that failed at join time
    // can't let the reconcile cron refund a player who is now playing.
    await Promise.all(
      seats.map((seat) =>
        seat.stakeCorrelationId
          ? confirmGoldDebitLedgered(seat.stakeCorrelationId).catch((error) => {
              console.error("sit_and_go.deal_confirm_failed", { tableId: dealt.id, playerId: seat.playerId, error });
            })
          : undefined,
      ),
    );
    await Promise.all(seats.map((seat) => awardWager(seat.playerId, null, dealt.entryFee)));
  } catch (error) {
    console.error("sit_and_go.after_deal_failed", { tableId: dealt.id, error });
  }
  return started;
}

const UNDEALT_TABLE_GRACE_MS = 5 * 60 * 1000;
const UNDEALT_SWEEP_LIMIT = 10;

/**
 * Tables left active with no game, which only a crash between the deal steps produces. Their players would
 * otherwise read as registered forever.
 */
export async function sweepUndealtSitAndGoTables(limit = UNDEALT_SWEEP_LIMIT): Promise<number> {
  const cutoffIso = new Date(Date.now() - UNDEALT_TABLE_GRACE_MS).toISOString();
  const stuck = await getUndealtActiveSitAndGoTables(cutoffIso, limit);
  let cancelled = 0;
  for (const table of stuck) {
    const seats = await getSitAndGoSeats(table.id);
    const after = await unwindUndealtSitAndGo(table, seats);
    if (after?.status === "cancelled" && after.version === table.version + 1) cancelled += 1;
  }
  return cancelled;
}

async function sweepUndealtQuietly(): Promise<void> {
  await sweepUndealtSitAndGoTables().catch((error: unknown) => {
    console.error("sit_and_go.undealt_sweep_failed", { error });
  });
}

/** Rule 1: the fee leaves before the table row exists, and a failure after that refunds. */
export async function openSitAndGoTable(
  token: string,
  tier: unknown,
): Promise<{ table: SitAndGoTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  if (!isStakesTier(tier)) {
    throw new SitAndGoRequestError("Choose a real stakes tier to open a table.", 400);
  }
  await sweepUndealtQuietly();
  if (await activeRegistrationFor(profile.id)) {
    throw new SitAndGoRequestError("You are already registered for a Sit & Go.", 409);
  }

  const entryFee = TIER_CONFIG[tier].minBuyIn;
  const feeCorrelationId = `sit_and_go_open_fee:${randomUUID()}`;
  const debited = await spendStakeLedgered(profile, entryFee, feeCorrelationId, "sit_and_go_open");
  if (!debited) {
    throw new SitAndGoRequestError(`You need ${entryFee.toLocaleString()} Gold to open this table.`, 400);
  }

  let table: StoredSitAndGoTable | null = null;
  try {
    table = await createSitAndGoTableRow(profile.id, tier, entryFee);
    await claimSitAndGoSeat(table.id, profile.id, token, feeCorrelationId);
  } catch (error) {
    await creditGoldByProfileLedgered(profile.id, entryFee, feeCorrelationId, "sit_and_go_open_refund").catch(
      (refundError) => {
        console.error("sit_and_go.open_refund_failed", { profileId: profile.id, entryFee, error: refundError });
      },
    );
    // The table row may have persisted without its host. Nobody could ever start or leave it, so clear it.
    if (table) await cancelEmptySitAndGoTable(table.id, profile.id).catch(() => null);
    if (error instanceof SitAndGoTableNotJoinable) throw new SitAndGoRequestError(error.message, 409);
    throw error;
  }

  await confirmGoldDebitLedgered(feeCorrelationId).catch((confirmError) => {
    console.error("sit_and_go.open_confirm_failed", { profileId: profile.id, feeCorrelationId, error: confirmError });
  });

  const seats = await getSitAndGoSeats(table.id);
  return { table: tableView(table, seats, profile.id), profile: debited };
}

async function openTablesFor(profile: PlayerProfile): Promise<SitAndGoOpenTableView[]> {
  const tables = await getOpenSitAndGoTables();
  if (tables.length === 0) return [];

  const hostIds = [...new Set(tables.map((t) => t.hostId))];
  const [profiles, seatCounts] = await Promise.all([
    getPublicProfilesByIds(hostIds),
    getSeatCountsForSitAndGoTables(tables.map((t) => t.id)),
  ]);

  return tables.map((t) => ({
    id: t.id,
    hostName: profiles.get(t.hostId)?.displayName ?? "Player",
    tier: t.tier,
    entryFee: t.entryFee,
    seatedCount: seatCounts.get(t.id) ?? 0,
    maxSeats: SEAT_COUNT,
    createdAt: t.createdAt,
    mine: t.hostId === profile.id,
  }));
}

export async function listOpenSitAndGoTables(
  token: string,
): Promise<{ tables: SitAndGoOpenTableView[]; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  return { tables: await openTablesFor(profile), profile };
}

async function myActiveTableFor(profile: PlayerProfile): Promise<SitAndGoTableView | null> {
  const table = await activeRegistrationFor(profile.id);
  if (!table) return null;
  const seats = await getSitAndGoSeats(table.id);
  return tableView(table, seats, profile.id);
}

export async function readMySitAndGoTable(
  token: string,
): Promise<{ table: SitAndGoTableView | null; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  return { table: await myActiveTableFor(profile), profile };
}

export async function readSitAndGoLobby(
  token: string,
): Promise<{ table: SitAndGoTableView | null; tables: SitAndGoOpenTableView[]; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await myActiveTableFor(profile);
  if (table) return { table, tables: [], profile };
  return { table: null, tables: await openTablesFor(profile), profile };
}

/** A specific table by id. 403 unless the reader is registered at it. */
export async function readSitAndGoTableById(
  token: string,
  tableId: string,
): Promise<{ table: SitAndGoTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getSitAndGoTableById(tableId);
  if (!table) throw new SitAndGoRequestError("No such table.", 404);

  const seats = await getSitAndGoSeats(tableId);
  if (seatOf(seats, profile.id) === null) throw new SitAndGoRequestError("That is not your table.", 403);

  return { table: tableView(table, seats, profile.id), profile };
}

export async function joinSitAndGoTable(
  token: string,
  tableId: string,
): Promise<{ table: SitAndGoTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  await sweepUndealtQuietly();
  const table = await getSitAndGoTableById(tableId);
  if (!table) throw new SitAndGoRequestError("No such table.", 404);
  if (await activeRegistrationFor(profile.id)) {
    throw new SitAndGoRequestError("You are already registered for a Sit & Go.", 409);
  }

  const feeCorrelationId = `sit_and_go_join_fee:${randomUUID()}`;
  const debited = await spendStakeLedgered(profile, table.entryFee, feeCorrelationId, "sit_and_go_join");
  if (!debited) {
    throw new SitAndGoRequestError(`You need ${table.entryFee.toLocaleString()} Gold to join this table.`, 400);
  }

  try {
    await claimSitAndGoSeat(tableId, profile.id, token, feeCorrelationId);
  } catch (error) {
    await creditGoldByProfileLedgered(profile.id, table.entryFee, feeCorrelationId, "sit_and_go_join_refund").catch(
      (refundError) => {
        console.error("sit_and_go.join_refund_failed", {
          tableId,
          profileId: profile.id,
          entryFee: table.entryFee,
          error: refundError,
        });
      },
    );
    if (error instanceof SitAndGoTableNotJoinable) throw new SitAndGoRequestError(error.message, 409);
    throw error;
  }

  await confirmGoldDebitLedgered(feeCorrelationId).catch((confirmError) => {
    console.error("sit_and_go.join_confirm_failed", {
      tableId,
      profileId: profile.id,
      feeCorrelationId,
      error: confirmError,
    });
  });

  const dealt = await dealSitAndGoTableIfReady(tableId);
  const current = dealt ?? (await getSitAndGoTableById(tableId)) ?? table;
  const seats = await getSitAndGoSeats(tableId);
  return { table: tableView(current, seats, profile.id), profile: debited };
}

/** Leaving before the table has dealt. Refunds exactly the caller's own entry fee. */
export async function leaveSitAndGoTable(
  token: string,
  tableId: string,
): Promise<{ profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getSitAndGoTableById(tableId);
  if (!table) throw new SitAndGoRequestError("No such table.", 404);

  const left = await leaveSitAndGoTableRow(tableId, profile.id);
  if (!left) throw new SitAndGoRequestError("You are not registered at that table, or it has already started.", 409);

  // Credited against the fee's own ledger id: if the reconcile cron already
  // refunded it (its confirm failed), this is a no-op, not a second refund.
  const correlationId = seatRefundCorrelationId(tableId, left);
  const refunded = await creditGoldByProfileLedgered(profile.id, table.entryFee, correlationId, "sit_and_go_leave_refund")
    .catch((error: unknown) => {
      console.error("sit_and_go.leave_refund_failed", { tableId, profileId: profile.id, correlationId, error });
      throw error;
    });
  return { profile: refunded.success ? { ...profile, goldBalance: refunded.goldBalance } : profile };
}

export async function settleSitAndGoIfFinished(state: GameState): Promise<PlayerProfile | null> {
  const winnerId = state.tournament?.winnerProfileId;
  if (!winnerId) return null;

  const table = await getSitAndGoTableByGameId(state.id);
  if (!table) return null;
  if (table.status !== "active") return null;

  const settled = await settleSitAndGoTable(table, winnerId);
  // Rule 2: a lost race did not happen, so it does not pay. Whoever won that
  // race is settling and paying this same table right now.
  if (!settled) return null;

  const seats = await getSitAndGoSeats(table.id);
  return payOutSitAndGo(settled, seats);
}

export function toSitAndGoErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That table could not be played.");
}
