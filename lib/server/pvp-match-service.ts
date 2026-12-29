import "server-only";
import { randomInt, randomUUID } from "crypto";
import { NextResponse } from "next/server";
import type { AnyDuelGame, DuelOutcome, DuelSeat } from "@/lib/pvp/match-contract";
import { MIN_DUEL_STAKE } from "@/lib/pvp/match-contract";
import { duelGame } from "@/lib/pvp/registry";
import type { PlayerProfile } from "@/lib/profile/types";
import { applyAchievementEvent } from "./achievement-store";
import { ArcadeRequestError, toArcadeErrorResponse } from "./arcade-request";
import { isBlockedEitherWay } from "./friends-store";
import { publicIdentity } from "./leaderboard-identity";
import { recordDuelResult } from "./leaderboard-store";
import {
  attachMatchToChallenge,
  cancelClaimedChallenge,
  claimChallenge,
  createChallenge,
  expireStaleChallenges,
  getChallengeById,
  listOpenChallenges,
  listStrandedClaims,
  OpenChallengeExists,
  releaseChallenge,
  reopenClaimedChallenge,
  type StoredPvpChallenge,
} from "./pvp-challenge-store";
import {
  ActivePvpMatchExists,
  advancePvpMatch,
  createPvpMatch,
  getActivePvpMatch,
  getPvpMatchByChallengeId,
  getPvpMatchById,
  getRecentlySettledPvpMatch,
  type StoredPvpMatch,
} from "./pvp-match-store";
import { applyMissionEvent } from "./mission-store";
import {
  confirmGoldDebitLedgered,
  creditGoldByProfileLedgered,
  ensureProfile,
  getPublicProfilesByIds,
  spendGoldByProfileLedgered,
  type LedgeredGoldResult,
} from "./profile-store";
import { awardWager } from "./progression-store";
import { buyWithStake } from "./stake";

/**
 * Money rules, which keep Gold conserved under retries and races. 1: a stake leaves the wallet before the row it
 * pays for exists, and any later failure refunds it. 2: pay only from a version-guarded write that returned a row,
 * reading the stored state. 3: settlement is a credit, never a second debit. 4: refund a challenge only when a
 * status-guarded write returned it.
 */

const OPENING_MOVE_GAMES: ReadonlySet<string> = new Set(["chess", "checkers", "othello", "mancala"]);

/**
 * Games that aren't dealt until the challenger is looking. Someone may accept minutes after the challenge went up, and
 * these run their clock at once, or show a hand the challenger could look at and then walk away from for a refund.
 */
const DEALT_ON_ARRIVAL_GAMES: ReadonlySet<string> = new Set(["trivia", "word-race", "liars-dice"]);

/** What a match holds until it is dealt. */
const NOT_DEALT = { awaitingChallenger: true } as const;

function awaitsChallenger(match: StoredPvpMatch): boolean {
  return (match.state as { awaitingChallenger?: unknown } | null)?.awaitingChallenger === true;
}

/** A crypto seed: it decides the questions and words of a staked match. */
function dealtState(game: AnyDuelGame): unknown {
  return game.createState(randomInt(0, 2 ** 31 - 1), Date.now());
}

export const OPENING_MOVE_WINDOW_MS = 60_000;

export const STRANDED_CLAIM_AFTER_MS = 15 * 60_000;

const NO_OPENING_MOVE: DuelOutcome = { winner: null, reason: "No first move" };
const NO_CHALLENGER: DuelOutcome = { winner: null, reason: "The challenger never arrived" };

/** The challenger's escrow. Its debit and whichever refund ends it share this key. */
function challengeStakeKey(challengeId: string): string {
  return `pvp_challenge_stake:${challengeId}`;
}

function acceptStakeKey(matchId: string): string {
  return `pvp_accept_stake:${matchId}`;
}

function matchPayoutKey(matchId: string, seat: DuelSeat): string {
  return `pvp_match_payout:${matchId}:${seat}`;
}

export class DuelRequestError extends ArcadeRequestError<never> {
  readonly name = "DuelRequestError";
}

interface DuelPlayerView {
  profileId: string;
  displayName: string;
  initials: string;
  avatarUrl: string | null;
  accent: string;
}

export interface DuelMatchView {
  id: string;
  game: string;
  version: number;
  status: "active" | "settled";
  yourSeat: DuelSeat;
  players: [DuelPlayerView, DuelPlayerView];
  stake: number;
  pot: number;
  /** Null while playing; on a settled match, null means a draw. */
  winnerSeat: DuelSeat | null;
  outcome: DuelOutcome | null;
  /** Null until the match is dealt, which waits for the challenger to arrive. */
  state: unknown;
}

export interface DuelChallengeView {
  id: string;
  game: string;
  challenger: DuelPlayerView;
  /** Null on an open-to-anyone challenge. */
  opponentId: string | null;
  stake: number;
  expiresAt: string;
  /** Whether the reader is the one whose Gold is escrowed against this. */
  mine: boolean;
}

function notDealtYet(): DuelRequestError {
  return new DuelRequestError("The match starts when the challenger arrives. If they don't, both stakes go back.", 409);
}

function requireGame(id: string): AnyDuelGame {
  const game = duelGame(id);
  if (!game) throw new DuelRequestError("That game is not available.", 404);
  return game;
}

/** Which seat this profile holds, or null if they are not in this match. */
function seatOf(match: StoredPvpMatch, profileId: string): DuelSeat | null {
  if (match.players[0] === profileId) return 0;
  if (match.players[1] === profileId) return 1;
  return null;
}

async function playerViews(ids: [string, string]): Promise<[DuelPlayerView, DuelPlayerView]> {
  const profiles = await getPublicProfilesByIds(ids);
  // A vanished profile leaves a seat labelled rather than blank. The FKs
  // cascade, so this should only be reachable mid-deletion.
  return ids.map((id) => ({ profileId: id, ...publicIdentity(profiles.get(id)) })) as [
    DuelPlayerView,
    DuelPlayerView,
  ];
}

/**
 * The engine's `snapshot` is the redaction boundary, per viewer. Anyone but the two players gets a 403 before
 * this.
 */
async function matchView(
  game: AnyDuelGame,
  match: StoredPvpMatch,
  seat: DuelSeat,
  now: number,
): Promise<DuelMatchView> {
  return {
    id: match.id,
    game: match.game,
    version: match.version,
    status: match.status,
    yourSeat: seat,
    players: await playerViews(match.players),
    stake: match.stake,
    pot: match.stake * 2,
    winnerSeat: match.winnerSeat,
    outcome: match.status === "settled" ? settledOutcome(game, match) : null,
    state: awaitsChallenger(match) ? null : game.snapshot(match.state, seat, now),
  };
}

function settledOutcome(game: AnyDuelGame, match: StoredPvpMatch): DuelOutcome | null {
  if (awaitsChallenger(match)) return NO_CHALLENGER;
  const outcome = game.result(match.state);
  if (outcome) return outcome;
  return match.winnerSeat === null ? NO_OPENING_MOVE : null;
}

async function creditSeats(
  match: StoredPvpMatch,
  credits: [DuelSeat, number][],
  reason: string,
): Promise<void> {
  // Independent profiles, no ordering between them, so run concurrently.
  await Promise.all(credits.map(async ([seat, amount]) => {
    const profileId = match.players[seat];
    const correlationId = matchPayoutKey(match.id, seat);
    try {
      const credited = await creditGoldByProfileLedgered(profileId, amount, correlationId, reason);
      if (!credited.success) throw new Error("No such profile.");
    } catch (error) {
      console.error("pvp.payout_credit_failed", {
        game: match.game,
        matchId: match.id,
        profileId,
        amount,
        correlationId,
        error,
      });
    }
  }));
}

async function payOutMatch(match: StoredPvpMatch): Promise<void> {
  if (match.winnerSeat === null) {
    // `stake` twice, not `pot / 2`: division loses a Gold on an odd pot.
    await creditSeats(match, [[0, match.stake], [1, match.stake]], "pvp_match_draw");
  } else {
    await creditSeats(match, [[match.winnerSeat, match.stake * 2]], "pvp_match_win");
  }

  await recordDuelResult(match.game, match.players, match.winnerSeat);

  if (match.winnerSeat !== null) {
    const winnerId = match.players[match.winnerSeat];
    await applyMissionEvent(winnerId, { kind: "duel_won" });
    await applyAchievementEvent(winnerId, { kind: "duel_won" });
  }
}

/** Rule 2: only the writer that wins the version race pays. */
async function settleIfFinished(
  game: AnyDuelGame,
  match: StoredPvpMatch,
): Promise<StoredPvpMatch> {
  const outcome = game.result(match.state);
  if (!outcome || match.status !== "active") return match;

  const settled = await advancePvpMatch(match, match.state, { winnerSeat: outcome.winner });
  // Rule 2: a lost race did not happen, so it does not pay. The writer that
  // won it is settling and paying this same match right now.
  if (!settled) return (await getPvpMatchById(match.id)) ?? match;

  await payOutMatch(settled);
  return settled;
}

/** Version 1 means seat 0 never moved, or never arrived to be dealt in. The void is a version-guarded settle, so a late first move races it safely. */
async function voidIfNeverOpened(
  match: StoredPvpMatch,
  now: number,
): Promise<StoredPvpMatch | null> {
  if (
    match.status !== "active"
    || !(OPENING_MOVE_GAMES.has(match.game) || awaitsChallenger(match))
    || match.version !== 1
    || now - Date.parse(match.createdAt) < OPENING_MOVE_WINDOW_MS
  ) {
    return null;
  }

  const voided = await advancePvpMatch(match, match.state, { winnerSeat: null });
  if (!voided) return (await getPvpMatchById(match.id)) ?? match;

  await creditSeats(voided, [[0, voided.stake], [1, voided.stake]], "pvp_match_void");
  return voided;
}

/**
 * Only for a row a guarded write just returned (rule 4). Uses the stake's own ledger key, so it cannot refund
 * twice.
 */
function refundChallenge(challenge: StoredPvpChallenge, reason: string): Promise<LedgeredGoldResult> {
  return creditGoldByProfileLedgered(
    challenge.challengerId,
    challenge.stake,
    challengeStakeKey(challenge.id),
    reason,
  );
}

/** Never throws. Rule 4: each row is returned to one sweep only. */
async function refundExpired(expired: StoredPvpChallenge[]): Promise<void> {
  // Independent challengers, no ordering between them, so run concurrently.
  await Promise.all(expired.map(async (challenge) => {
    try {
      await refundChallenge(challenge, "pvp_challenge_expired_refund");
    } catch (error) {
      console.error("pvp.expiry_refund_failed", {
        challengeId: challenge.id,
        profileId: challenge.challengerId,
        stake: challenge.stake,
        correlationId: challengeStakeKey(challenge.id),
        error,
      });
    }
  }));
}

/**
 * A claim whose accept died partway. If its match exists, finish the link and the debit confirmation; otherwise
 * cancel and refund the challenger.
 */
export async function sweepStrandedDuelClaims(
  now: Date = new Date(),
): Promise<{ refunded: number; linked: number }> {
  const stranded = await listStrandedClaims(new Date(now.getTime() - STRANDED_CLAIM_AFTER_MS));
  let refunded = 0;
  let linked = 0;

  for (const claim of stranded) {
    try {
      const match = await getPvpMatchByChallengeId(claim.id);
      if (match) {
        // Confirmed before linking so reconcile-stale-stakes never refunds an
        // ante that is sitting in a live pot.
        await confirmGoldDebitLedgered(challengeStakeKey(claim.id));
        await confirmGoldDebitLedgered(acceptStakeKey(match.id));
        await attachMatchToChallenge(claim.id, match.id);
        linked += 1;
        continue;
      }
      const released = await cancelClaimedChallenge(claim.id);
      if (!released) continue;
      const credited = await refundChallenge(released, "pvp_challenge_stranded_refund");
      if (credited.success && !credited.alreadyApplied) refunded += 1;
    } catch (error) {
      console.error("pvp.stranded_claim_sweep_failed", {
        challengeId: claim.id,
        profileId: claim.challengerId,
        stake: claim.stake,
        correlationId: challengeStakeKey(claim.id),
        error,
      });
    }
  }
  return { refunded, linked };
}

export async function sweepDuelEscrow(
  now: Date = new Date(),
): Promise<{ expired: number; strandedRefunded: number; strandedLinked: number }> {
  const expired = await expireStaleChallenges(now);
  await refundExpired(expired);
  const stranded = await sweepStrandedDuelClaims(now);
  return { expired: expired.length, strandedRefunded: stranded.refunded, strandedLinked: stranded.linked };
}

export async function openDuelChallenge(
  token: string,
  gameId: string,
  stake: number,
  opponentId: string | null,
): Promise<{ challenge: DuelChallengeView; profile: PlayerProfile }> {
  const game = requireGame(gameId);
  const profile = await ensureProfile(token);
  if (!Number.isInteger(stake) || stake < MIN_DUEL_STAKE) {
    throw new DuelRequestError(
      `Wager at least ${MIN_DUEL_STAKE.toLocaleString()} Gold to open a duel.`,
      400,
    );
  }

  if (opponentId) {
    if (opponentId === profile.id) {
      throw new DuelRequestError("You cannot challenge yourself.", 400);
    }
    const targets = await getPublicProfilesByIds([opponentId]);
    if (!targets.has(opponentId)) throw new DuelRequestError("No such player.", 404);
    // Checked before the wallet is touched, so a blocked challenge costs
    // nothing and needs no refund.
    if (await isBlockedEitherWay(profile.id, opponentId)) {
      throw new DuelRequestError("You cannot challenge that player.", 403);
    }
  }

  // A lapsed row still holds the one-open-per-game slot, so sweep before inserting, and before the debit so a
  // failing sweep costs nothing.
  await refundExpired(await expireStaleChallenges());

  // Rule 1. Ledgered: a challenge can sit staked for a while, and the reconcile cron can only refund a crash it
  // has a ledger row for.
  const challengeId = randomUUID();
  const payment = {
    profile,
    amount: stake,
    stakeId: challengeStakeKey(challengeId),
    reason: "pvp_challenge_open",
    purpose: "stake this duel",
  };
  const open = () => createChallenge({
    id: challengeId,
    game: game.id,
    challengerId: profile.id,
    opponentId,
    tier: "custom",
    stake,
  });
  const { bought: challenge, profile: paid } = await buyWithStake(payment, open, () => getChallengeById(challengeId))
    .catch((error: unknown) => {
      if (error instanceof OpenChallengeExists) throw new DuelRequestError(error.message, 409);
      throw error;
    });

  const [challenger] = await playerViews([profile.id, profile.id]);
  return {
    challenge: {
      id: challenge.id,
      game: challenge.game,
      challenger,
      opponentId: challenge.opponentId,
      stake: challenge.stake,
      expiresAt: challenge.expiresAt,
      mine: true,
    },
    profile: paid,
  };
}

export async function listDuelChallenges(
  token: string,
  gameId: string,
): Promise<{ challenges: DuelChallengeView[]; profile: PlayerProfile }> {
  const game = requireGame(gameId);
  const profile = await ensureProfile(token);

  await refundExpired(await expireStaleChallenges());
  await sweepStrandedDuelClaims().catch((error) => {
    console.error("pvp.stranded_claim_sweep_failed", { error });
  });

  const rows = await listOpenChallenges(profile.id, game.id);
  if (rows.length === 0) return { challenges: [], profile };

  const challengerIds = [...new Set(rows.map((row) => row.challengerId))];
  const profiles = await getPublicProfilesByIds(challengerIds);

  return {
    challenges: rows.flatMap((row) => {
      const challenger = profiles.get(row.challengerId);
      if (!challenger) return [];
      return [{
        id: row.id,
        game: row.game,
        challenger: {
          profileId: row.challengerId,
          displayName: challenger.displayName,
          initials: challenger.initials,
          avatarUrl: challenger.avatarUrl,
          accent: challenger.accent,
        },
        opponentId: row.opponentId,
        stake: row.stake,
        expiresAt: row.expiresAt,
        mine: row.challengerId === profile.id,
      }];
    }),
    profile,
  };
}

/** Rule 4: a double-tapped Cancel refunds once. */
export async function cancelDuelChallenge(
  token: string,
  challengeId: string,
): Promise<{ profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const released = await releaseChallenge(challengeId, profile.id, "cancelled");
  if (!released) {
    throw new DuelRequestError("That challenge is no longer open.", 409);
  }
  let refunded: LedgeredGoldResult;
  try {
    refunded = await refundChallenge(released, "pvp_challenge_cancel_refund");
  } catch (error) {
    console.error("pvp.cancel_refund_failed", {
      challengeId: released.id,
      profileId: profile.id,
      stake: released.stake,
      correlationId: challengeStakeKey(released.id),
      error,
    });
    throw error;
  }
  return { profile: refunded.success ? { ...profile, goldBalance: refunded.goldBalance } : profile };
}

/**
 * Never throws. Reopens the claim, or cancels and refunds when it cannot. If both fail, sweepStrandedDuelClaims
 * settles it later.
 */
async function unwindClaim(claimed: StoredPvpChallenge): Promise<void> {
  try {
    await reopenClaimedChallenge(claimed.id);
    return;
  } catch (reopenError) {
    console.warn("pvp.accept_reopen_failed", { challengeId: claimed.id, error: reopenError });
  }

  try {
    const released = await cancelClaimedChallenge(claimed.id);
    if (released) await refundChallenge(released, "pvp_challenge_accept_failed_refund");
  } catch (error) {
    console.error("pvp.accept_unwind_failed", {
      challengeId: claimed.id,
      profileId: claimed.challengerId,
      stake: claimed.stake,
      correlationId: challengeStakeKey(claimed.id),
      error,
    });
  }
}

type AcceptStage = "claimed" | "debiting" | "creating";

/**
 * Never refunds on a guess: a debit whose call threw is left to reconcile-stale-stakes, and a match insert that
 * threw is looked up first, since it may have committed.
 */
async function recoverFailedAccept(
  error: unknown,
  stage: AcceptStage,
  claimed: StoredPvpChallenge,
  acceptorId: string,
  matchId: string,
): Promise<StoredPvpMatch> {
  const mapped = error instanceof ActivePvpMatchExists
    ? new DuelRequestError(error.message, 409)
    : error;

  if (stage === "creating") {
    let existing: StoredPvpMatch | null | undefined = null;
    if (!(error instanceof ActivePvpMatchExists)) {
      existing = await getPvpMatchByChallengeId(claimed.id).catch((lookupError: unknown) => {
        console.error("pvp.accept_lookup_failed", { challengeId: claimed.id, matchId, error: lookupError });
        return undefined;
      });
    }
    if (existing) return existing;
    if (existing === undefined) throw mapped;

    const stakeCorrelationId = acceptStakeKey(matchId);
    await creditGoldByProfileLedgered(acceptorId, claimed.stake, stakeCorrelationId, "pvp_challenge_accept_refund")
      .catch((refundError: unknown) => {
        // Unconfirmed and uncredited, so reconcile-stale-stakes refunds it.
        console.error("pvp.accept_refund_failed", {
          challengeId: claimed.id,
          profileId: acceptorId,
          stake: claimed.stake,
          correlationId: stakeCorrelationId,
          error: refundError,
        });
      });
  }

  await unwindClaim(claimed);
  throw mapped;
}

/**
 * Claim, then pay, then build. The claim is status-guarded, so only one acceptor can ever pay into a stake; every
 * later failure goes through recoverFailedAccept.
 */
export async function acceptDuelChallenge(
  token: string,
  challengeId: string,
): Promise<{ match: DuelMatchView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);

  const claimed = await claimChallenge(challengeId, profile.id);
  if (!claimed) {
    // One message for taken, expired, withdrawn and addressed to someone else: telling them apart would leak who
    // is challenging whom.
    throw new DuelRequestError("That challenge is no longer available.", 409);
  }

  const matchId = randomUUID();
  const stakeCorrelationId = acceptStakeKey(matchId);
  const game = duelGame(claimed.game);
  if (!game) {
    await unwindClaim(claimed);
    throw new DuelRequestError("That game is not available.", 404);
  }
  let stage: AcceptStage = "claimed";
  let goldBalance = profile.goldBalance;
  let match: StoredPvpMatch;

  try {
    if (await isBlockedEitherWay(profile.id, claimed.challengerId)) {
      throw new DuelRequestError("You cannot play that player.", 403);
    }

    stage = "debiting";
    const debited = await spendGoldByProfileLedgered(
      profile.id,
      claimed.stake,
      stakeCorrelationId,
      "pvp_challenge_accept",
    );
    if (!debited.success) {
      stage = "claimed";
      throw new DuelRequestError(
        `You need ${claimed.stake.toLocaleString()} Gold to accept this duel.`,
        400,
      );
    }
    goldBalance = debited.goldBalance;

    stage = "creating";
    // The challenger is seat 0 and moves first.
    const state = DEALT_ON_ARRIVAL_GAMES.has(game.id) ? NOT_DEALT : dealtState(game);
    match = await createPvpMatch({
      id: matchId,
      challengeId: claimed.id,
      game: claimed.game,
      players: [claimed.challengerId, profile.id],
      tier: claimed.tier,
      stake: claimed.stake,
      state,
    });
  } catch (error) {
    match = await recoverFailedAccept(error, stage, claimed, profile.id, matchId);
  }

  // Both stakes are in the pot now. The challenger's is confirmed again in case its confirm failed at open:
  // the reconcile cron refunds any stake still unconfirmed.
  await Promise.all([challengeStakeKey(claimed.id), stakeCorrelationId].map((correlationId) =>
    confirmGoldDebitLedgered(correlationId).catch((confirmError: unknown) => {
      console.error("pvp.accept_confirm_failed", { matchId: match.id, correlationId, error: confirmError });
    })));
  await attachMatchToChallenge(claimed.id, match.id).catch((attachError: unknown) => {
    console.error("pvp.accept_attach_failed", { challengeId: claimed.id, matchId: match.id, error: attachError });
  });

  await Promise.all([
    awardWager(claimed.challengerId, claimed.stake),
    awardWager(profile.id, claimed.stake),
  ]);

  return {
    match: await matchView(game, match, 1, Date.now()),
    profile: { ...profile, goldBalance },
  };
}

export async function readDuelMatch(
  token: string,
  gameId: string,
): Promise<{ match: DuelMatchView | null; profile: PlayerProfile }> {
  const game = requireGame(gameId);
  const profile = await ensureProfile(token);

  let match = await getActivePvpMatch(profile.id, game.id);
  if (!match) {
    const recent = await getRecentlySettledPvpMatch<unknown>(profile.id, game.id);
    if (!recent) return { match: null, profile };
    const recentSeat = seatOf(recent, profile.id);
    if (recentSeat === null) return { match: null, profile };
    return { match: await matchView(game, recent, recentSeat, Date.now()), profile };
  }

  const seat = seatOf(match, profile.id);
  if (seat === null) return { match: null, profile };

  const now = Date.now();
  // Before the tick: a challenger who never moved is refunded, not flagged.
  const voided = await voidIfNeverOpened(match, now);
  if (voided) return { match: await matchView(game, voided, seat, now), profile };

  if (awaitsChallenger(match)) {
    // The challenger's own read deals them in. A lost race means another of their tabs already has.
    if (seat === 0) {
      match = (await advancePvpMatch(match, dealtState(game), null)) ?? (await getPvpMatchById(match.id)) ?? match;
    }
    return { match: await matchView(game, match, seat, Date.now()), profile };
  }

  const ticked = game.tick?.(match.state, now) ?? null;
  if (ticked !== null) {
    // A tick that loses the race can be dropped, but re-read so the reader sees the winner's state.
    const advanced = await advancePvpMatch(match, ticked, null);
    match = advanced ?? (await getPvpMatchById(match.id)) ?? match;
  }

  match = await settleIfFinished(game, match);
  return { match: await matchView(game, match, seat, now), profile };
}

/** A specific match by id, live or finished. 403 unless the reader is in it. */
export async function readDuelMatchById(
  token: string,
  matchId: string,
): Promise<{ match: DuelMatchView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const match = await getPvpMatchById(matchId);
  if (!match) throw new DuelRequestError("No such match.", 404);

  const seat = seatOf(match, profile.id);
  if (seat === null) throw new DuelRequestError("That is not your match.", 403);

  const game = requireGame(match.game);
  return { match: await matchView(game, match, seat, Date.now()), profile };
}

/** `version` pins the move to the state the player saw. Turn order is the engine's job. */
export async function playDuelMove(
  token: string,
  input: { matchId: string; version: number; move: unknown },
): Promise<{ match: DuelMatchView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const current = await getPvpMatchById(input.matchId);
  if (!current) throw new DuelRequestError("No such match.", 404);

  const seat = seatOf(current, profile.id);
  if (seat === null) throw new DuelRequestError("That is not your match.", 403);

  const game = requireGame(current.game);
  const now = Date.now();

  if (current.status !== "active") {
    throw new DuelRequestError("That match is already over.", 409, {
      round: (await matchView(game, current, seat, now)) as never,
    });
  }
  const voided = await voidIfNeverOpened(current, now);
  if (voided) {
    throw new DuelRequestError("The first move came too late, so the match was called off and both stakes went back.", 409, {
      round: (await matchView(game, voided, seat, now)) as never,
    });
  }
  if (current.version !== input.version) {
    throw new DuelRequestError("That match moved on. Here is where it actually stands.", 409, {
      round: (await matchView(game, current, seat, now)) as never,
    });
  }

  if (awaitsChallenger(current)) throw notDealtYet();

  // The clock is applied before the move: a player whose flag fell while the
  // request was in flight has lost, and must not get one more move in.
  const ticked = game.tick?.(current.state, now) ?? current.state;
  const applied = game.applyMove(ticked, seat, input.move, now);
  if ("reject" in applied) {
    throw new DuelRequestError(applied.reject, 409, {
      round: (await matchView(game, current, seat, now)) as never,
    });
  }

  const outcome = game.result(applied.next);
  const stored = await advancePvpMatch(
    current,
    applied.next,
    outcome ? { winnerSeat: outcome.winner } : null,
  );
  if (!stored) {
    // Rule 2: a lost race did not happen, so it does not pay and it does not
    // move. Hand back where the match actually stands.
    const live = (await getPvpMatchById(current.id)) ?? current;
    throw new DuelRequestError("That match moved on. Here is where it actually stands.", 409, {
      round: (await matchView(game, live, seat, now)) as never,
    });
  }

  // Rule 2: paid only after the guarded write is confirmed.
  if (outcome) await payOutMatch(stored);

  return { match: await matchView(game, stored, seat, now), profile };
}

export async function resignDuelMatch(
  token: string,
  matchId: string,
): Promise<{ match: DuelMatchView; profile: PlayerProfile }> {
  const profile = await ensureProfile(token);
  const current = await getPvpMatchById(matchId);
  if (!current) throw new DuelRequestError("No such match.", 404);

  const seat = seatOf(current, profile.id);
  if (seat === null) throw new DuelRequestError("That is not your match.", 403);

  const game = requireGame(current.game);
  const now = Date.now();
  if (current.status !== "active") {
    return { match: await matchView(game, current, seat, now), profile };
  }
  // Resigning a match nobody opened would hand an absent challenger the pot,
  // or cost them theirs, for a game that never started.
  const voided = await voidIfNeverOpened(current, now);
  if (voided) return { match: await matchView(game, voided, seat, now), profile };

  // Nothing has been dealt, so there is nothing to give up yet. It starts or is refunded within the minute.
  if (awaitsChallenger(current)) throw notDealtYet();

  const next = game.resign
    ? game.resign(current.state, seat, now)
    : current.state;
  const outcome = game.result(next) ?? {
    winner: (seat === 0 ? 1 : 0) as DuelSeat,
    reason: "Resigned",
  };

  const stored = await advancePvpMatch(current, next, { winnerSeat: outcome.winner });
  if (!stored) {
    const live = (await getPvpMatchById(current.id)) ?? current;
    return { match: await matchView(game, live, seat, now), profile };
  }

  await payOutMatch(stored);
  return { match: await matchView(game, stored, seat, now), profile };
}

export function toDuelErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That duel could not be played.");
}
