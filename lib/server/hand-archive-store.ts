import "server-only";
import { handReachedShowdown, seatCardsWereShown } from "@/lib/game/table-rules";
import type { Card, GameState, Winner } from "@/lib/game/types";
import { ensureProfile } from "./profile-store";
import { adminClient } from "./supabase-admin";

const MAX_ARCHIVED_ACTIONS = 200;

interface ArchivedAction {
  at: string;
  text: string;
  kind: string;
}

interface ArchivedPlayer {
  seatId: string;
  seatPosition: number;
  profileId: string | null;
  displayName: string;
  isHuman: boolean;
  holeCards: Card[];
  /** Whether the table saw them: anything that replays a hand must hide the rest. */
  cardsWereShown: boolean;
  committed: number;
  amountWon: number;
  netProfit: number;
}

interface ArchivedHand {
  gameId: string;
  handNumber: number;
  tier: string;
  community: Card[];
  pot: number;
  winners: Winner[];
  reachedShowdown: boolean;
  finalVersion: number;
  endedAt: string;
}

interface MemoryArchive {
  hand: ArchivedHand;
  actions: ArchivedAction[];
  players: ArchivedPlayer[];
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
    // The room takes no cut. The column stays for hands played before 2026-12-29, when it did.
    p_rake: 0,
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

/** Nothing in the app reads an archive back; tests check what was recorded in memory mode. */
export function __readArchivedHandForTest(gameId: string, handNumber: number): MemoryArchive | null {
  return memoryArchives.get(archiveKey(gameId, handNumber)) ?? null;
}

export function __archivedHandCountForTest(gameId: string): number {
  return [...memoryArchives.values()].filter((archive) => archive.hand.gameId === gameId).length;
}
