import "server-only";
import { handReachedShowdown, seatCardsWereShown } from "@/lib/game/engine";
import type { Card, GameState, Winner } from "@/lib/game/types";
import { ensureProfile } from "./profile-store";
import { adminClient } from "./supabase-admin";

const MAX_ARCHIVED_ACTIONS = 200;

export const HISTORY_PAGE_SIZE = 20;
const MAX_HISTORY_PAGE_SIZE = 50;

export interface ArchivedAction {
  at: string;
  text: string;
  kind: string;
}

export interface ArchivedPlayer {
  seatId: string;
  seatPosition: number;
  profileId: string | null;
  displayName: string;
  isHuman: boolean;
  holeCards: Card[] | null;
  cardsWereShown: boolean;
  committed: number;
  amountWon: number;
  netProfit: number;
  isMine: boolean;
}

export interface ArchivedHand {
  gameId: string;
  handNumber: number;
  tier: string;
  community: Card[];
  pot: number;
  rake: number;
  winners: Winner[];
  reachedShowdown: boolean;
  finalVersion: number;
  endedAt: string;
}

export interface ArchivedHandDetail extends ArchivedHand {
  actions: ArchivedAction[];
  players: ArchivedPlayer[];
}

export interface HandHistoryEntry extends ArchivedHand {
  seatId: string;
  amountWon: number;
  netProfit: number;
  won: boolean;
}

export interface HandHistoryPage {
  entries: HandHistoryEntry[];
  /** Pass back as `cursor` for the next page; null when the list is exhausted. */
  nextCursor: string | null;
}

interface HistoryCursor {
  endedAt: string;
  gameId: string;
  handNumber: number;
}

function encodeCursor(entry: HandHistoryEntry): string {
  return `${entry.endedAt}|${entry.gameId}|${entry.handNumber}`;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Matched as text, not through Date: Postgres keeps microseconds, and truncating them would make the cursor skip
 * hands.
 */
const TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)?$/;

/**
 * Strict because these values are interpolated into a PostgREST `or(...)` filter: an unchecked cursor is
 * attacker-controlled filter syntax. A bad one means "from the top".
 */
function decodeCursor(cursor: string | null): HistoryCursor | null {
  if (!cursor) return null;
  const parts = cursor.split("|");
  if (parts.length !== 3) return null;
  const [endedAt, gameId, handNumber] = parts;

  if (!UUID_PATTERN.test(gameId)) return null;
  if (!TIMESTAMP_PATTERN.test(endedAt)) return null;
  const parsedHand = Number(handNumber);
  if (!Number.isInteger(parsedHand) || parsedHand <= 0) return null;

  return { endedAt, gameId, handNumber: parsedHand };
}

/** Strictly after the cursor in (ended_at desc, game_id, hand_number) order. */
function isAfterCursor(entry: { endedAt: string; gameId: string; handNumber: number }, cursor: HistoryCursor) {
  if (entry.endedAt !== cursor.endedAt) return entry.endedAt < cursor.endedAt;
  if (entry.gameId !== cursor.gameId) return entry.gameId > cursor.gameId;
  return entry.handNumber > cursor.handNumber;
}

/** Hole cards are always present here. Redaction happens per read. */
type StoredPlayer = Omit<ArchivedPlayer, "isMine" | "holeCards"> & { holeCards: Card[] };

interface MemoryArchive {
  hand: ArchivedHand;
  actions: ArchivedAction[];
  players: StoredPlayer[];
}

declare global {
  var __riverRoomHandArchives: Map<string, MemoryArchive> | undefined;
}

const memoryArchives = globalThis.__riverRoomHandArchives ?? new Map<string, MemoryArchive>();
globalThis.__riverRoomHandArchives = memoryArchives;

function archiveKey(gameId: string, handNumber: number) {
  return `${gameId}:${handNumber}`;
}

function buildArchiveRows(state: GameState, profileIdBySeatId: Map<string, string>) {
  const reachedShowdown = handReachedShowdown(state);
  const players = state.seats
    // Only seats actually dealt into this hand. A seat that busted before it
    // started, or was taken after it ended, was not in this hand at all.
    .filter((seat) => seat.holeCards.length > 0)
    .map((seat) => ({
      seatId: seat.id,
      seatPosition: seat.position,
      profileId: profileIdBySeatId.get(seat.id) ?? null,
      displayName: seat.name,
      isHuman: seat.isHuman,
      holeCards: seat.holeCards,
      cardsWereShown: seatCardsWereShown(state, seat),
      committed: seat.committed,
      amountWon: state.winners.find((winner) => winner.seatId === seat.id)?.amount ?? 0,
      netProfit: (state.winners.find((winner) => winner.seatId === seat.id)?.amount ?? 0) - seat.committed,
    }));

  const hand: ArchivedHand = {
    gameId: state.id,
    handNumber: state.handNumber,
    tier: state.tier,
    community: state.community,
    pot: state.pot,
    rake: state.rake,
    winners: state.winners,
    reachedShowdown,
    finalVersion: state.version,
    endedAt: new Date().toISOString(),
  };

  const actions: ArchivedAction[] = state.log
    .slice(-MAX_ARCHIVED_ACTIONS)
    .map((entry) => ({ at: entry.at, text: entry.text, kind: entry.kind }));

  return { hand, actions, players };
}

/** Idempotent per (game, hand): the two hand-completion paths can race. */
export async function archiveCompletedHand(state: GameState): Promise<void> {
  const profileIdBySeatId = new Map<string, string>();
  for (const seat of state.seats) {
    if (!seat.isHuman || !seat.ownerToken || seat.holeCards.length === 0) continue;
    const profile = await ensureProfile(seat.ownerToken);
    profileIdBySeatId.set(seat.id, profile.id);
  }

  const { hand, actions, players } = buildArchiveRows(state, profileIdBySeatId);
  if (players.length === 0) return;

  const supabase = adminClient();
  if (!supabase) {
    const key = archiveKey(hand.gameId, hand.handNumber);
    if (memoryArchives.has(key)) return;
    memoryArchives.set(key, { hand, actions, players });
    return;
  }

  const { error } = await supabase.rpc("archive_hand", {
    p_game_id: hand.gameId,
    p_hand_number: hand.handNumber,
    p_tier: hand.tier,
    p_community: hand.community,
    p_pot: hand.pot,
    p_rake: hand.rake,
    p_winners: hand.winners,
    p_actions: actions,
    p_reached_showdown: hand.reachedShowdown,
    p_final_version: hand.finalVersion,
    p_players: players.map((player) => ({
      seat_id: player.seatId,
      seat_position: player.seatPosition,
      profile_id: player.profileId,
      display_name: player.displayName,
      is_human: player.isHuman,
      hole_cards: player.holeCards,
      cards_were_shown: player.cardsWereShown,
      committed: player.committed,
      amount_won: player.amountWon,
      net_profit: player.netProfit,
    })),
  });
  if (error) throw new Error(`Could not archive hand: ${error.message}`);
}

/**
 * The redaction gate, and the only place hole cards leave this module: a caller sees their own, and others' only
 * if they were shown at the table (seatCardsWereShown).
 */
function redactPlayer(player: StoredPlayer, callerProfileId: string): ArchivedPlayer {
  const isMine = player.profileId !== null && player.profileId === callerProfileId;
  return {
    ...player,
    isMine,
    holeCards: isMine || player.cardsWereShown ? player.holeCards : null,
  };
}

export async function listHandHistory(
  profileId: string,
  options: { limit?: number; cursor?: string | null } = {},
): Promise<HandHistoryPage> {
  // NaN survives `??`, Math.max and Math.min and would reach PostgREST as `limit=NaN`.
  const requested = Number(options.limit);
  const limit = Number.isFinite(requested)
    ? Math.min(Math.max(requested, 1), MAX_HISTORY_PAGE_SIZE)
    : HISTORY_PAGE_SIZE;
  const cursor = decodeCursor(options.cursor ?? null);

  const supabase = adminClient();
  if (!supabase) {
    const rows = [...memoryArchives.values()]
      .flatMap((archive) =>
        archive.players
          .filter((player) => player.profileId === profileId)
          .map((player) => ({ archive, player })),
      )
      .sort((a, b) =>
        b.archive.hand.endedAt.localeCompare(a.archive.hand.endedAt)
        || a.archive.hand.gameId.localeCompare(b.archive.hand.gameId)
        || a.archive.hand.handNumber - b.archive.hand.handNumber)
      .filter(({ archive }) => (cursor ? isAfterCursor(archive.hand, cursor) : true));

    const page = rows.slice(0, limit + 1);
    const entries = page.slice(0, limit).map(({ archive, player }): HandHistoryEntry => ({
      ...archive.hand,
      seatId: player.seatId,
      amountWon: player.amountWon,
      netProfit: player.netProfit,
      won: player.amountWon > 0,
    }));
    const last = entries[entries.length - 1];
    return {
      entries,
      nextCursor: page.length > limit && last ? encodeCursor(last) : null,
    };
  }

  let query = supabase
    .from("hand_archive_players")
    .select("game_id, hand_number, seat_id, amount_won, net_profit, ended_at")
    .eq("profile_id", profileId)
    .order("ended_at", { ascending: false })
    .order("game_id", { ascending: true })
    .order("hand_number", { ascending: true })
    .limit(limit + 1);
  if (cursor) {
    // The SQL keyset predicate, spelled in PostgREST: strictly past the
    // cursor on the leading column, or tied on it and past the next one.
    query = query.or(
      [
        `ended_at.lt.${cursor.endedAt}`,
        `and(ended_at.eq.${cursor.endedAt},game_id.gt.${cursor.gameId})`,
        `and(ended_at.eq.${cursor.endedAt},game_id.eq.${cursor.gameId},hand_number.gt.${cursor.handNumber})`,
      ].join(","),
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(`Could not load hand history: ${error.message}`);

  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  const pageRows = rows.slice(0, limit);
  if (pageRows.length === 0) return { entries: [], nextCursor: null };

  const { data: archiveData, error: archiveError } = await supabase
    .from("hand_archives")
    .select("game_id, hand_number, tier, community, pot, rake, winners, reached_showdown, final_version")
    .in("game_id", [...new Set(pageRows.map((row) => String(row.game_id)))])
    .in("hand_number", [...new Set(pageRows.map((row) => Number(row.hand_number)))]);
  if (archiveError) throw new Error(`Could not load hand history: ${archiveError.message}`);

  const archivesByHand = new Map<string, Record<string, unknown>>();
  for (const archive of (archiveData ?? []) as unknown as Record<string, unknown>[]) {
    archivesByHand.set(`${String(archive.game_id)}:${Number(archive.hand_number)}`, archive);
  }

  const entries = pageRows.flatMap((row): HandHistoryEntry[] => {
    const gameId = String(row.game_id);
    const handNumber = Number(row.hand_number);
    const archive = archivesByHand.get(`${gameId}:${handNumber}`);
    if (!archive) return [];
    return [{
      gameId,
      handNumber,
      tier: String(archive.tier),
      community: (archive.community ?? []) as Card[],
      pot: Number(archive.pot),
      rake: Number(archive.rake),
      winners: (archive.winners ?? []) as Winner[],
      reachedShowdown: Boolean(archive.reached_showdown),
      finalVersion: Number(archive.final_version),
      endedAt: String(row.ended_at),
      seatId: String(row.seat_id),
      amountWon: Number(row.amount_won),
      netProfit: Number(row.net_profit),
      won: Number(row.amount_won) > 0,
    }];
  });
  const last = entries[entries.length - 1];
  return {
    entries,
    nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
  };
}

export async function getArchivedHand(
  profileId: string,
  gameId: string,
  handNumber: number,
): Promise<ArchivedHandDetail | null> {
  const supabase = adminClient();
  if (!supabase) {
    const archive = memoryArchives.get(archiveKey(gameId, handNumber));
    if (!archive) return null;
    if (!archive.players.some((player) => player.profileId === profileId)) return null;
    return {
      ...archive.hand,
      actions: archive.actions,
      players: archive.players.map((player) => redactPlayer(player, profileId)),
    };
  }

  const { data: handRow, error: handError } = await supabase
    .from("hand_archives")
    .select("*")
    .eq("game_id", gameId)
    .eq("hand_number", handNumber)
    .maybeSingle();
  if (handError) throw new Error(`Could not load the hand: ${handError.message}`);
  if (!handRow) return null;

  const { data: playerRows, error: playerError } = await supabase
    .from("hand_archive_players")
    .select("*")
    .eq("game_id", gameId)
    .eq("hand_number", handNumber)
    .order("seat_position", { ascending: true });
  if (playerError) throw new Error(`Could not load the hand's players: ${playerError.message}`);

  const players = (playerRows ?? []).map((row) => ({
    seatId: String(row.seat_id),
    seatPosition: Number(row.seat_position),
    profileId: row.profile_id ? String(row.profile_id) : null,
    displayName: String(row.display_name),
    isHuman: Boolean(row.is_human),
    holeCards: (row.hole_cards ?? []) as Card[],
    cardsWereShown: Boolean(row.cards_were_shown),
    committed: Number(row.committed),
    amountWon: Number(row.amount_won),
    netProfit: Number(row.net_profit),
  }));

  if (!players.some((player) => player.profileId === profileId)) return null;

  return {
    gameId: String(handRow.game_id),
    handNumber: Number(handRow.hand_number),
    tier: String(handRow.tier),
    community: (handRow.community ?? []) as Card[],
    pot: Number(handRow.pot),
    rake: Number(handRow.rake),
    winners: (handRow.winners ?? []) as Winner[],
    reachedShowdown: Boolean(handRow.reached_showdown),
    finalVersion: Number(handRow.final_version),
    endedAt: String(handRow.ended_at),
    actions: (handRow.actions ?? []) as ArchivedAction[],
    players: players.map((player) => redactPlayer(player, profileId)),
  };
}
