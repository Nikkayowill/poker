import "server-only";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { createHeadsUpGame } from "@/lib/game/engine";
import type { GameState, PlayerAction } from "@/lib/game/types";
import { isStakesTier, TIER_CONFIG, type StakesTier } from "@/lib/game/tiers";
import type { PlayerProfile } from "@/lib/profile/types";
import { applyAchievementEvent } from "./achievement-store";
import { ArcadeRequestError, toArcadeErrorResponse } from "./arcade-request";
import { createStoredGame, updateStoredGame } from "./game-store";
import {
  cancelEmptyHeadsUpTable,
  claimHeadsUpSeat,
  createHeadsUpTableRow,
  dealHeadsUpTable,
  findOpenHeadsUpTable,
  getActiveHeadsUpTableFor,
  getHeadsUpSeats,
  getHeadsUpTableByGameId,
  getHeadsUpTableById,
  getHeadsUpTablesInvitingPlayer,
  leaveHeadsUpTable as leaveHeadsUpTableRow,
  settleHeadsUpTable,
  HeadsUpTableNotJoinable,
  type HeadsUpSeatRow,
  type HeadsUpTableStatus,
  type StoredHeadsUpTable,
} from "./heads-up-store";
import { publicIdentity } from "./leaderboard-identity";
import { recordDuelResult } from "./leaderboard-store";
import { applyMissionEvent } from "./mission-store";
import {
  confirmGoldDebitLedgered,
  creditGoldByProfileLedgered,
  ensureProfile,
  getProfileById,
  getPublicProfilesByIds,
  spendGoldByProfileLedgered,
} from "./profile-store";
import { awardWager } from "./progression-store";

/**
 * Money rules. 1: a stake leaves the wallet before the seat it pays for exists, and any later failure refunds it.
 * 2: pay only after the version-guarded settle returns a row. 3: settlement is one credit of stake * 2, never a
 * second debit. 4: a pre-deal leave refunds once, through a guarded write. The hands themselves run through the
 * ordinary poker engine and routes.
 */

export class HeadsUpRequestError extends ArcadeRequestError<never> {
  readonly name = "HeadsUpRequestError";
}

interface HeadsUpPlayerView {
  profileId: string;
  seat: 0 | 1;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  accent: string;
}

export interface HeadsUpTableView {
  id: string;
  status: HeadsUpTableStatus;
  version: number;
  tier: StakesTier;
  stake: number;
  pot: number;
  hostId: string;
  yourSeat: 0 | 1 | null;
  isHost: boolean;
  players: HeadsUpPlayerView[];
  winnerId: string | null;
  gameId: string | null;
}

async function playerViews(seats: HeadsUpSeatRow[]): Promise<HeadsUpPlayerView[]> {
  if (seats.length === 0) return [];
  const profiles = await getPublicProfilesByIds(seats.map((s) => s.playerId));
  return seats.map((s) => ({ profileId: s.playerId, seat: s.seat, ...publicIdentity(profiles.get(s.playerId)) }));
}

function seatOf(seats: HeadsUpSeatRow[], profileId: string): 0 | 1 | null {
  return seats.find((s) => s.playerId === profileId)?.seat ?? null;
}

async function tableView(
  table: StoredHeadsUpTable,
  seats: HeadsUpSeatRow[],
  readerId: string,
): Promise<HeadsUpTableView> {
  return {
    id: table.id,
    status: table.status,
    version: table.version,
    tier: table.tier,
    stake: table.stake,
    pot: table.stake * 2,
    hostId: table.hostId,
    yourSeat: seatOf(seats, readerId),
    isHost: table.hostId === readerId,
    players: await playerViews(seats),
    winnerId: table.winnerId,
    gameId: table.gameId,
  };
}

/**
 * The stake's own ledger id, so this app and the reconcile cron can never both refund it. Seats from before stake
 * ids get a fixed id.
 */
export function headsUpSeatRefundId(tableId: string, seat: HeadsUpSeatRow): string {
  return seat.stakeCorrelationId ?? `heads_up_seat_refund:${tableId}:${seat.playerId}:${seat.joinedAt}`;
}

const RETIRE_ACTION: PlayerAction = { type: "leave-seat" };

/**
 * The deal guard refused this game. Archive it: stale sweeps only read "playing" games, so its stacks can never be
 * paid out as cash.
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
    console.error("heads_up.unlinked_game_retire_failed", { gameId: state.id, error });
  }
}

/**
 * The game row is written before the table links to it because game_id is a foreign key; the deal guard then
 * checks the exact seated players.
 */
async function dealHeadsUpTableIfReady(tableId: string): Promise<StoredHeadsUpTable | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const [table, seats] = await Promise.all([getHeadsUpTableById(tableId), getHeadsUpSeats(tableId)]);
    if (!table || table.status !== "waiting" || seats.length < 2) return null;

    const profiles = await Promise.all(seats.map((seat) => getProfileById(seat.playerId)));
    if (profiles.some((profile) => !profile)) {
      return null;
    }

    const entrants = seats.map((seat, index) => ({
      token: seat.token,
      profile: profiles[index] as PlayerProfile,
    }));
    const state: GameState = createHeadsUpGame(entrants, table.tier);
    try {
      await createStoredGame(state);
    } catch (error) {
      console.error("heads_up.deal_create_game_failed", { tableId, gameId: state.id, error });
      return null;
    }

    let dealt: StoredHeadsUpTable | null;
    try {
      dealt = await dealHeadsUpTable({ tableId, seats, gameId: state.id });
    } catch (error) {
      console.error("heads_up.deal_guard_failed", { tableId, gameId: state.id, error });
      const current = await getHeadsUpTableById(tableId).catch(() => undefined);
      if (current === undefined) return null;
      dealt = current?.gameId === state.id ? current : null;
    }

    if (dealt) {
      await afterHeadsUpDeal(dealt);
      return dealt;
    }
    await retireUnlinkedGame(state);
  }
  return null;
}

async function afterHeadsUpDeal(dealt: StoredHeadsUpTable): Promise<void> {
  try {
    const seats = await getHeadsUpSeats(dealt.id);
    // Confirming each stake again means a confirm that failed at join time
    // can't let the reconcile cron refund a player who is now playing.
    await Promise.all(
      seats.map((seat) =>
        seat.stakeCorrelationId
          ? confirmGoldDebitLedgered(seat.stakeCorrelationId).catch((error) => {
              console.error("heads_up.deal_confirm_failed", { tableId: dealt.id, playerId: seat.playerId, error });
            })
          : undefined,
      ),
    );
    await Promise.all(seats.map((seat) => awardWager(seat.playerId, null, dealt.stake)));
  } catch (error) {
    console.error("heads_up.after_deal_failed", { tableId: dealt.id, error });
  }
}

function requireTier(tier: string): StakesTier {
  if (!isStakesTier(tier)) throw new HeadsUpRequestError("Choose a real stakes tier.", 400);
  return tier;
}

/**
 * Joins the oldest open table at this tier or opens one. Debits first (rule 1); a join that loses its seat refunds
 * and asks the player to try again.
 */
export async function openHeadsUpQuickPlay(
  token: string,
  tierInput: string,
): Promise<{ table: HeadsUpTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const tier = requireTier(tierInput);
  const stake = TIER_CONFIG[tier].minBuyIn;

  if (await getActiveHeadsUpTableFor(profile.id)) {
    throw new HeadsUpRequestError("You are already in a heads-up match.", 409);
  }

  // Ledgered: a table can wait for an opponent a while, and the reconcile cron can only refund a crash it has a
  // ledger row for.
  const stakeCorrelationId = `heads_up_quick_play_stake:${randomUUID()}`;
  const debited = await spendGoldByProfileLedgered(profile.id, stake, stakeCorrelationId, "heads_up_quick_play");
  if (!debited.success) throw new HeadsUpRequestError(`You need ${stake.toLocaleString()} Gold to play this tier.`, 400);
  const confirmDebit = () =>
    confirmGoldDebitLedgered(stakeCorrelationId).catch((confirmError) => {
      console.error("heads_up.quick_play_confirm_failed", { profileId: profile.id, stakeCorrelationId, error: confirmError });
    });

  const open = await findOpenHeadsUpTable(tier, profile.id);
  let seatedAt: StoredHeadsUpTable;
  let created: StoredHeadsUpTable | null = null;
  try {
    if (open) {
      await claimHeadsUpSeat(open.id, profile.id, token, stakeCorrelationId);
      seatedAt = open;
    } else {
      created = await createHeadsUpTableRow(profile.id, tier, stake, null);
      await claimHeadsUpSeat(created.id, profile.id, token, stakeCorrelationId);
      seatedAt = created;
    }
  } catch (error) {
    await creditGoldByProfileLedgered(profile.id, stake, stakeCorrelationId, "heads_up_quick_play_refund").catch(
      (refundError) => {
        console.error("heads_up.quick_play_refund_failed", { profileId: profile.id, stake, error: refundError });
      },
    );
    if (created) await cancelEmptyHeadsUpTable(created.id, profile.id).catch(() => null);
    if (error instanceof HeadsUpTableNotJoinable) throw new HeadsUpRequestError(error.message, 409);
    throw error;
  }

  // The seat is real from here on, so nothing below may refund it. A deal
  // that fails leaves the table waiting, and leaving it still refunds.
  await confirmDebit();
  const dealt = open ? await dealHeadsUpTableIfReady(seatedAt.id) : null;
  const current = dealt ?? (await getHeadsUpTableById(seatedAt.id)) ?? seatedAt;
  const seats = await getHeadsUpSeats(seatedAt.id);
  return { table: await tableView(current, seats, profile.id), profile: { ...profile, goldBalance: debited.goldBalance } };
}

export async function openHeadsUpInvite(
  token: string,
  tierInput: string,
  friendProfileId: string,
): Promise<{ table: HeadsUpTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const tier = requireTier(tierInput);
  const stake = TIER_CONFIG[tier].minBuyIn;

  if (friendProfileId === profile.id) {
    throw new HeadsUpRequestError("You cannot invite yourself.", 400);
  }
  if (await getActiveHeadsUpTableFor(profile.id)) {
    throw new HeadsUpRequestError("You are already in a heads-up match.", 409);
  }

  const stakeCorrelationId = `heads_up_invite_stake:${randomUUID()}`;
  const debited = await spendGoldByProfileLedgered(profile.id, stake, stakeCorrelationId, "heads_up_invite");
  if (!debited.success) throw new HeadsUpRequestError(`You need ${stake.toLocaleString()} Gold to play this tier.`, 400);

  let table: StoredHeadsUpTable | null = null;
  try {
    table = await createHeadsUpTableRow(profile.id, tier, stake, friendProfileId);
    await claimHeadsUpSeat(table.id, profile.id, token, stakeCorrelationId);
  } catch (error) {
    await creditGoldByProfileLedgered(profile.id, stake, stakeCorrelationId, "heads_up_invite_refund").catch(
      (refundError) => {
        console.error("heads_up.invite_refund_failed", { profileId: profile.id, stake, error: refundError });
      },
    );
    if (table) await cancelEmptyHeadsUpTable(table.id, profile.id).catch(() => null);
    if (error instanceof HeadsUpTableNotJoinable) throw new HeadsUpRequestError(error.message, 409);
    throw error;
  }

  await confirmGoldDebitLedgered(stakeCorrelationId).catch((confirmError) => {
    console.error("heads_up.invite_confirm_failed", { profileId: profile.id, stakeCorrelationId, error: confirmError });
  });

  const seats = await getHeadsUpSeats(table.id);
  return { table: await tableView(table, seats, profile.id), profile: { ...profile, goldBalance: debited.goldBalance } };
}

export async function readPendingHeadsUpInviteFor(profileId: string): Promise<HeadsUpTableView[]> {
  const tables = await getHeadsUpTablesInvitingPlayer(profileId);
  if (tables.length === 0) return [];
  return Promise.all(
    tables.map(async (table) => tableView(table, await getHeadsUpSeats(table.id), profileId)),
  );
}

export async function joinHeadsUpTable(
  token: string,
  tableId: string,
): Promise<{ table: HeadsUpTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getHeadsUpTableById(tableId);
  if (!table) throw new HeadsUpRequestError("No such table.", 404);
  if (await getActiveHeadsUpTableFor(profile.id)) {
    throw new HeadsUpRequestError("You are already in a heads-up match.", 409);
  }

  const stakeCorrelationId = `heads_up_join_stake:${randomUUID()}`;
  const debited = await spendGoldByProfileLedgered(profile.id, table.stake, stakeCorrelationId, "heads_up_join");
  if (!debited.success) {
    throw new HeadsUpRequestError(`You need ${table.stake.toLocaleString()} Gold to join this match.`, 400);
  }

  try {
    await claimHeadsUpSeat(tableId, profile.id, token, stakeCorrelationId);
  } catch (error) {
    await creditGoldByProfileLedgered(profile.id, table.stake, stakeCorrelationId, "heads_up_join_refund").catch(
      (refundError) => {
        console.error("heads_up.join_refund_failed", { tableId, profileId: profile.id, stake: table.stake, error: refundError });
      },
    );
    if (error instanceof HeadsUpTableNotJoinable) throw new HeadsUpRequestError(error.message, 409);
    throw error;
  }

  await confirmGoldDebitLedgered(stakeCorrelationId).catch((confirmError) => {
    console.error("heads_up.join_confirm_failed", { profileId: profile.id, stakeCorrelationId, error: confirmError });
  });

  const dealt = await dealHeadsUpTableIfReady(tableId);
  const current = dealt ?? (await getHeadsUpTableById(tableId)) ?? table;
  const seats = await getHeadsUpSeats(tableId);
  return { table: await tableView(current, seats, profile.id), profile: { ...profile, goldBalance: debited.goldBalance } };
}

/** The caller's own live (waiting or active) table, or null -- the waiting-room poll. */
export async function readMyHeadsUpTable(token: string): Promise<{ table: HeadsUpTableView | null; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getActiveHeadsUpTableFor(profile.id);
  if (!table) return { table: null, profile };

  const seats = await getHeadsUpSeats(table.id);
  return { table: await tableView(table, seats, profile.id), profile };
}

/** A specific table by id. 403 unless the reader is seated at it. */
export async function readHeadsUpTableById(
  token: string,
  tableId: string,
): Promise<{ table: HeadsUpTableView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getHeadsUpTableById(tableId);
  if (!table) throw new HeadsUpRequestError("No such table.", 404);

  const seats = await getHeadsUpSeats(tableId);
  if (seatOf(seats, profile.id) === null) throw new HeadsUpRequestError("That is not your match.", 403);

  return { table: await tableView(table, seats, profile.id), profile };
}

/** Leaving before the match has dealt. Refunds exactly the caller's own stake. */
export async function leaveHeadsUpTable(token: string, tableId: string): Promise<{ profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const table = await getHeadsUpTableById(tableId);
  if (!table) throw new HeadsUpRequestError("No such table.", 404);

  const left = await leaveHeadsUpTableRow(tableId, profile.id);
  if (!left) throw new HeadsUpRequestError("You are not in that match, or it has already started.", 409);

  // Credited against the stake's own ledger id, so this is a no-op if the reconcile cron already refunded it.
  const correlationId = headsUpSeatRefundId(tableId, left);
  const refunded = await creditGoldByProfileLedgered(profile.id, table.stake, correlationId, "heads_up_leave_refund")
    .catch((error: unknown) => {
      console.error("heads_up.leave_refund_failed", { tableId, profileId: profile.id, correlationId, error });
      throw error;
    });
  return { profile: refunded.success ? { ...profile, goldBalance: refunded.goldBalance } : profile };
}

/**
 * Called after every mutation from both the actions and advance routes, since either can discover the finish. The
 * version guard makes the second call a no-op.
 */
export async function settleHeadsUpIfFinished(state: GameState): Promise<PlayerProfile | null> {
  const winnerId = state.tournament?.winnerProfileId;
  if (!winnerId) return null;

  try {
    const table = await getHeadsUpTableByGameId(state.id);
    if (!table) return null;
    if (table.status !== "active") return null;

    const settled = await settleHeadsUpTable(table, winnerId);
    // Rule 2: a lost race did not happen, so it does not pay. Whoever won
    // that race is settling and paying this same table right now.
    if (!settled) return null;

    const profile = await payHeadsUpPot(settled, winnerId);

    await applyMissionEvent(winnerId, { kind: "heads_up_won" });
    await applyAchievementEvent(winnerId, { kind: "heads_up_won" });
    const seats = await getHeadsUpSeats(table.id);
    const orderedPlayerIds: [string, string] = [
      seats.find((seat) => seat.seat === 0)?.playerId ?? winnerId,
      seats.find((seat) => seat.seat === 1)?.playerId ?? winnerId,
    ];
    const winnerSeat = seats.find((seat) => seat.playerId === winnerId)?.seat ?? 0;
    await recordDuelResult("heads-up", orderedPlayerIds, winnerSeat);
    return profile;
  } catch (error) {
    console.error("heads_up.settle_failed", { gameId: state.id, error });
    return null;
  }
}

/** Rule 3. The correlation id is fixed to the table, so a retry can never pay twice. */
async function payHeadsUpPot(table: StoredHeadsUpTable, winnerId: string): Promise<PlayerProfile | null> {
  const pot = table.stake * 2;
  try {
    const paid = await creditGoldByProfileLedgered(winnerId, pot, `heads_up_payout:${table.id}`, "heads_up_payout");
    if (!paid.success || paid.alreadyApplied) return null;
    return await getProfileById(winnerId);
  } catch (error) {
    console.error("heads_up.payout_credit_failed", { tableId: table.id, winnerId, pot, error });
    return null;
  }
}

export function toHeadsUpErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That heads-up match could not be played.");
}
