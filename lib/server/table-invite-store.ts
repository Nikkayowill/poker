import "server-only";
import { randomUUID } from "crypto";
import type { PendingTableInvite } from "@/lib/social/types";
import { isBlockedEitherWay } from "./friends-store";
import { getStoredGame } from "./game-store";
import { getPublicProfilesByIds } from "./profile-store";
import { adminClient } from "./supabase-admin";

export type { PendingTableInvite };

export const TABLE_INVITE_TTL_MS = 5 * 60 * 1000;

export const PENDING_INVITE_LIMIT = 20;

const SWEEP_INTERVAL_MS = 60 * 1000;

const UNIQUE_VIOLATION = "23505";

export function tableInviteExpiry(from: Date = new Date()): string {
  return new Date(from.getTime() + TABLE_INVITE_TTL_MS).toISOString();
}

export type RespondInviteAction = "accept" | "decline";

export type RespondInviteResult =
  | { status: "accepted"; gameId: string; roomCode: string }
  | { status: "declined" }
  | { status: "not_found" };

export type CreateInviteResult =
  | { status: "sent"; inviteId: string; expiresAt: string }
  | { status: "already_pending" }
  | { status: "blocked" }
  | { status: "self" }
  | { status: "unknown_profile" }
  /** The table finished, or never existed. */
  | { status: "table_gone" }
  /** A public table has no room code to carry, and the column is not null. */
  | { status: "table_not_private" };

interface MemoryInvite {
  id: string;
  gameId: string;
  inviterId: string;
  inviteeId: string;
  roomCode: string;
  status: "pending" | "accepted" | "declined" | "expired" | "revoked";
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
}

declare global {
  var __riverRoomTableInvites: Map<string, MemoryInvite> | undefined;
  var __riverRoomInviteSweepAt: number | undefined;
}

const memoryInvites = globalThis.__riverRoomTableInvites ?? new Map<string, MemoryInvite>();
globalThis.__riverRoomTableInvites = memoryInvites;

export function __resetTableInvitesMemory(): void {
  memoryInvites.clear();
  globalThis.__riverRoomInviteSweepAt = undefined;
}

interface InviteTable {
  smallBlind: number;
  bigBlind: number;
}

async function loadInviteTables(gameIds: string[]): Promise<Map<string, InviteTable>> {
  const unique = [...new Set(gameIds)];
  if (unique.length === 0) return new Map();

  const supabase = adminClient();
  if (!supabase) {
    const states = await Promise.all(unique.map((id) => getStoredGame(id)));
    return new Map(
      states.flatMap((state) =>
        state && state.status === "playing"
          ? [[state.id, { smallBlind: state.smallBlind, bigBlind: state.bigBlind }] as const]
          : [],
      ),
    );
  }

  const { data, error } = await supabase
    .from("games")
    .select("id, small_blind, big_blind")
    .in("id", unique)
    .eq("status", "playing");
  if (error) throw new Error(`Could not load the invited tables: ${error.message}`);
  return new Map(
    (data ?? []).map((row) => [
      String(row.id),
      { smallBlind: Number(row.small_blind), bigBlind: Number(row.big_blind) },
    ]),
  );
}

export async function expireStaleTableInvites(now: Date = new Date()): Promise<number> {
  const stamp = now.toISOString();
  const supabase = adminClient();

  if (!supabase) {
    let swept = 0;
    for (const invite of memoryInvites.values()) {
      if (invite.status !== "pending" || invite.expiresAt > stamp) continue;
      invite.status = "expired";
      invite.respondedAt = stamp;
      swept += 1;
    }
    return swept;
  }

  const { data, error } = await supabase
    .from("table_invites")
    .update({ status: "expired", responded_at: stamp })
    .eq("status", "pending")
    .lte("expires_at", stamp)
    .select("id");
  if (error) throw new Error(`Could not expire stale invites: ${error.message}`);
  return (data ?? []).length;
}

/**
 * At most once per interval, and a failed sweep never fails the poll. Claimed before the await so concurrent polls
 * do not all sweep.
 */
async function maybeSweepStaleInvites(): Promise<void> {
  const now = Date.now();
  const last = globalThis.__riverRoomInviteSweepAt ?? 0;
  if (now - last < SWEEP_INTERVAL_MS) return;
  globalThis.__riverRoomInviteSweepAt = now;

  try {
    await expireStaleTableInvites(new Date(now));
  } catch (error) {
    console.error("table_invites.sweep_failed", { error });
  }
}

export async function getPendingTableInvites(profileId: string): Promise<PendingTableInvite[]> {
  const me = profileId.toLowerCase();
  const nowIso = new Date().toISOString();

  await maybeSweepStaleInvites();

  const supabase = adminClient();
  let rows: { id: string; gameId: string; inviterId: string; createdAt: string; expiresAt: string }[];

  if (!supabase) {
    rows = [...memoryInvites.values()]
      .filter((invite) =>
        invite.inviteeId === me && invite.status === "pending" && invite.expiresAt > nowIso)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, PENDING_INVITE_LIMIT)
      .map((invite) => ({
        id: invite.id,
        gameId: invite.gameId,
        inviterId: invite.inviterId,
        createdAt: invite.createdAt,
        expiresAt: invite.expiresAt,
      }));
  } else {
    const { data, error } = await supabase
      .from("table_invites")
      .select("id, game_id, inviter_id, created_at, expires_at")
      .eq("invitee_id", me)
      .eq("status", "pending")
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(PENDING_INVITE_LIMIT);
    if (error) throw new Error(`Could not load your invites: ${error.message}`);

    rows = (data ?? []).map((row) => ({
      id: String(row.id),
      gameId: String(row.game_id),
      inviterId: String(row.inviter_id),
      createdAt: String(row.created_at),
      expiresAt: String(row.expires_at),
    }));
  }

  if (rows.length === 0) return [];

  const inviterIds = [...new Set(rows.map((row) => row.inviterId))];
  const [profiles, tables, blocked] = await Promise.all([
    getPublicProfilesByIds(inviterIds),
    loadInviteTables(rows.map((row) => row.gameId)),
    Promise.all(inviterIds.map(async (id) => ((await isBlockedEitherWay(me, id)) ? id : null))),
  ]);
  const blockedIds = new Set(blocked.filter((id): id is string => id !== null));

  return rows.flatMap((row) => {
    if (blockedIds.has(row.inviterId)) return [];
    const inviter = profiles.get(row.inviterId);
    const table = tables.get(row.gameId);
    if (!inviter || !table) return [];
    return [{
      id: row.id,
      profileId: row.inviterId,
      displayName: inviter.displayName,
      initials: inviter.initials,
      avatarUrl: inviter.avatarUrl,
      avatarPreset: inviter.avatarPreset,
      accent: inviter.accent,
      gameId: row.gameId,
      smallBlind: table.smallBlind,
      bigBlind: table.bigBlind,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
    }];
  });
}

export async function createTableInvite(
  inviterId: string,
  inviteeId: string,
  gameId: string,
): Promise<CreateInviteResult> {
  const inviter = inviterId.toLowerCase();
  const invitee = inviteeId.toLowerCase();
  if (inviter === invitee) return { status: "self" };

  const profiles = await getPublicProfilesByIds([invitee]);
  if (!profiles.has(invitee)) return { status: "unknown_profile" };
  if (await isBlockedEitherWay(inviter, invitee)) return { status: "blocked" };

  const game = await getStoredGame(gameId);
  if (!game || game.status !== "playing") return { status: "table_gone" };
  if (!game.isPrivate || !game.roomCode) return { status: "table_not_private" };

  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = tableInviteExpiry(now);

  const supabase = adminClient();
  if (!supabase) {
    const live = [...memoryInvites.values()].some((invite) =>
      invite.status === "pending"
      && invite.expiresAt > createdAt
      && invite.gameId === gameId
      && invite.inviterId === inviter
      && invite.inviteeId === invitee);
    if (live) return { status: "already_pending" };

    const id = randomUUID();
    memoryInvites.set(id, {
      id,
      gameId,
      inviterId: inviter,
      inviteeId: invitee,
      roomCode: game.roomCode,
      status: "pending",
      createdAt,
      expiresAt,
      respondedAt: null,
    });
    return { status: "sent", inviteId: id, expiresAt };
  }

  // A lapsed pending row would hold the unique index and block a legitimate re-invite, so this sweep is not
  // throttled.
  await expireStaleTableInvites(now);

  const { data, error } = await supabase
    .from("table_invites")
    .insert({
      game_id: gameId,
      inviter_id: inviter,
      invitee_id: invitee,
      room_code: game.roomCode,
      status: "pending",
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error) {
    // table_invites_one_pending_per_target. Checking first and inserting
    // second is a race; the index is what actually decides.
    if (error.code === UNIQUE_VIOLATION) return { status: "already_pending" };
    throw new Error(`Could not send that invite: ${error.message}`);
  }
  return { status: "sent", inviteId: String(data.id), expiresAt };
}

export async function findPendingTableInvite(
  profileId: string,
  inviteId: string,
): Promise<{ gameId: string; expiresAt: string } | null> {
  const me = profileId.toLowerCase();
  const nowIso = new Date().toISOString();

  const supabase = adminClient();
  if (!supabase) {
    const invite = memoryInvites.get(inviteId);
    if (
      !invite
      || invite.status !== "pending"
      || invite.inviteeId !== me
      || invite.expiresAt <= nowIso
    ) {
      return null;
    }
    return { gameId: invite.gameId, expiresAt: invite.expiresAt };
  }

  const { data, error } = await supabase
    .from("table_invites")
    .select("game_id, expires_at")
    .eq("id", inviteId)
    .eq("invitee_id", me)
    .eq("status", "pending")
    .gt("expires_at", nowIso)
    .maybeSingle();
  if (error) throw new Error(`Could not read that invite: ${error.message}`);
  if (!data) return null;
  return { gameId: String(data.game_id), expiresAt: String(data.expires_at) };
}

/**
 * Accepting must happen once: the route turns it into a seat that costs a buy-in. The status predicate and the
 * room_code read are one statement.
 */
export async function respondToTableInvite(
  profileId: string,
  inviteId: string,
  action: RespondInviteAction,
): Promise<RespondInviteResult> {
  const me = profileId.toLowerCase();
  const now = new Date();
  const stamp = now.toISOString();
  const settled = action === "accept" ? "accepted" : "declined";

  const supabase = adminClient();
  if (!supabase) {
    const invite = memoryInvites.get(inviteId);
    if (
      !invite
      || invite.status !== "pending"
      || invite.inviteeId !== me
      || invite.expiresAt <= stamp
    ) {
      return { status: "not_found" };
    }
    if (action === "accept" && (await isBlockedEitherWay(me, invite.inviterId))) {
      return { status: "not_found" };
    }

    invite.status = settled;
    invite.respondedAt = stamp;
    return action === "accept"
      ? { status: "accepted", gameId: invite.gameId, roomCode: invite.roomCode }
      : { status: "declined" };
  }

  if (action === "accept") {
    // One read before the write, for the block only. Everything else the
    // caller could lie about is decided by the predicates on the update.
    const { data: owner, error: ownerError } = await supabase
      .from("table_invites")
      .select("inviter_id")
      .eq("id", inviteId)
      .eq("invitee_id", me)
      .eq("status", "pending")
      .maybeSingle();
    if (ownerError) throw new Error(`Could not read that invite: ${ownerError.message}`);
    if (!owner) return { status: "not_found" };
    if (await isBlockedEitherWay(me, String(owner.inviter_id))) return { status: "not_found" };
  }

  const { data, error } = await supabase
    .from("table_invites")
    .update({ status: settled, responded_at: stamp })
    .eq("id", inviteId)
    .eq("invitee_id", me)
    .eq("status", "pending")
    .gt("expires_at", stamp)
    .select("game_id, room_code");
  if (error) throw new Error(`Could not update that invite: ${error.message}`);

  const row = (data ?? [])[0];
  if (!row) return { status: "not_found" };
  return action === "accept"
    ? { status: "accepted", gameId: String(row.game_id), roomCode: String(row.room_code) }
    : { status: "declined" };
}
