import "server-only";
import { randomInt, randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FriendSummary, FriendsOverview, RecentOpponent } from "@/lib/social/types";
import { getHeadToHeadRecords, listRecentOpponentIds } from "./head-to-head-store";
import { createNotification } from "./notifications-store";
import { getPublicProfilesByIds } from "./profile-store";
import { adminClient } from "./supabase-admin";

const RECENT_OPPONENTS_LIMIT = 8;

const FRIENDS_PAGE_SIZE = 100;

type SendRequestResult =
  | { status: "sent"; requestId: string }
  | { status: "already_pending" }
  | { status: "already_friends" }
  | { status: "blocked" }
  | { status: "self" }
  | { status: "unknown_profile" };

type RespondAction = "accept" | "decline" | "cancel";

type RespondResult =
  | { status: "accepted" }
  | { status: "declined" }
  | { status: "cancelled" }
  | { status: "not_found" };

/**
 * unique_violation. The partial unique indexes are what detect a duplicate request; checking first and inserting
 * second is a race.
 */
const UNIQUE_VIOLATION = "23505";

function canonicalPair(x: string, y: string): [string, string] {
  const a = x.toLowerCase();
  const b = y.toLowerCase();
  return a < b ? [a, b] : [b, a];
}

interface MemoryRequest {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
  createdAt: string;
  respondedAt: string | null;
}

interface MemoryFriendship {
  profileA: string;
  profileB: string;
  createdAt: string;
}

interface MemoryFriendsDb {
  blocks: Set<string>;
  requests: Map<string, MemoryRequest>;
  friendships: Map<string, MemoryFriendship>;
  inviteCodes: Map<string, string>;
}

declare global {
  var __riverRoomFriends: MemoryFriendsDb | undefined;
}

const memoryDb: MemoryFriendsDb = globalThis.__riverRoomFriends ?? {
  blocks: new Set<string>(),
  requests: new Map<string, MemoryRequest>(),
  friendships: new Map<string, MemoryFriendship>(),
  inviteCodes: new Map<string, string>(),
};
globalThis.__riverRoomFriends = memoryDb;

export function __resetFriendsMemory(): void {
  memoryDb.blocks.clear();
  memoryDb.requests.clear();
  memoryDb.friendships.clear();
  memoryDb.inviteCodes.clear();
}

function memoryBlockExists(x: string, y: string): boolean {
  return memoryDb.blocks.has(`${x}:${y}`) || memoryDb.blocks.has(`${y}:${x}`);
}

function memoryPendingBetween(x: string, y: string): MemoryRequest | null {
  for (const request of memoryDb.requests.values()) {
    if (request.status !== "pending") continue;
    const pair = new Set([request.requesterId, request.addresseeId]);
    if (pair.has(x) && pair.has(y)) return request;
  }
  return null;
}

async function hydrate<T extends { profileId: string }>(
  rows: T[],
): Promise<(T & Omit<FriendSummary, "profileId" | "since">)[]> {
  if (rows.length === 0) return [];
  const profiles = await getPublicProfilesByIds(rows.map((row) => row.profileId));
  return rows.flatMap((row) => {
    const profile = profiles.get(row.profileId);
    if (!profile) return [];
    return [{
      ...row,
      displayName: profile.displayName,
      initials: profile.initials,
      avatarUrl: profile.avatarUrl,
      avatarPreset: profile.avatarPreset,
      accent: profile.accent,
      duelRecord: null,
    }];
  });
}

async function friendRowsFor(profileId: string): Promise<{ profileId: string; since: string }[]> {
  const me = profileId.toLowerCase();
  const supabase = adminClient();

  if (!supabase) {
    return [...memoryDb.friendships.values()]
      .filter((row) => row.profileA === me || row.profileB === me)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, FRIENDS_PAGE_SIZE)
      .map((row) => ({
        profileId: row.profileA === me ? row.profileB : row.profileA,
        since: row.createdAt,
      }));
  }

  const [asA, asB] = await Promise.all([
    supabase
      .from("friendships")
      .select("profile_b, created_at")
      .eq("profile_a", me)
      .order("created_at", { ascending: false })
      .limit(FRIENDS_PAGE_SIZE),
    supabase
      .from("friendships")
      .select("profile_a, created_at")
      .eq("profile_b", me)
      .order("created_at", { ascending: false })
      .limit(FRIENDS_PAGE_SIZE),
  ]);

  for (const result of [asA, asB]) {
    if (result.error) throw new Error(`Could not load your friends: ${result.error.message}`);
  }

  return [
    ...(asA.data ?? []).map((row) => ({
      profileId: String(row.profile_b),
      since: String(row.created_at),
    })),
    ...(asB.data ?? []).map((row) => ({
      profileId: String(row.profile_a),
      since: String(row.created_at),
    })),
  ]
    .sort((a, b) => b.since.localeCompare(a.since))
    .slice(0, FRIENDS_PAGE_SIZE);
}

/** Just the ids, for callers that hydrate profiles themselves (the friends leaderboard). */
export async function listFriendIds(profileId: string): Promise<string[]> {
  return (await friendRowsFor(profileId)).map((row) => row.profileId);
}

async function recentOpponentsFor(profileId: string, known: ReadonlySet<string>): Promise<RecentOpponent[]> {
  const candidateIds = (await listRecentOpponentIds(profileId, RECENT_OPPONENTS_LIMIT + known.size))
    .filter((id) => !known.has(id));
  if (candidateIds.length === 0) return [];

  const blocked = await blockedCounterparts(profileId);
  const ids = candidateIds.filter((id) => !blocked.has(id)).slice(0, RECENT_OPPONENTS_LIMIT);
  if (ids.length === 0) return [];

  const order = new Map(ids.map((id, index) => [id, index]));
  const [hydrated, records] = await Promise.all([
    hydrate(ids.map((id) => ({ profileId: id }))),
    getHeadToHeadRecords(profileId, ids),
  ]);

  return hydrated
    .flatMap((person) => {
      const duelRecord = records.get(person.profileId);
      return duelRecord ? [{ ...person, duelRecord }] : [];
    })
    .sort((a, b) => (order.get(a.profileId) ?? 0) - (order.get(b.profileId) ?? 0));
}

async function withRecentOpponents(
  profileId: string,
  overview: Omit<FriendsOverview, "recentOpponents">,
): Promise<FriendsOverview> {
  const known = new Set([
    ...overview.friends.map((person) => person.profileId),
    ...overview.incoming.map((person) => person.profileId),
    ...overview.outgoing.map((person) => person.profileId),
  ]);
  return { ...overview, recentOpponents: await recentOpponentsFor(profileId, known) };
}

async function buildFriendsOverview(
  me: string,
  friendRows: { profileId: string; since: string }[],
  pending: Array<{ id: string; requesterId: string; addresseeId: string; createdAt: string }>,
): Promise<FriendsOverview> {
  const [friends, incoming, outgoing, records] = await Promise.all([
    hydrate(friendRows),
    hydrate(pending
      .filter((row) => row.addresseeId === me)
      .map((row) => ({ id: row.id, profileId: row.requesterId, createdAt: row.createdAt }))),
    hydrate(pending
      .filter((row) => row.requesterId === me)
      .map((row) => ({ id: row.id, profileId: row.addresseeId, createdAt: row.createdAt }))),
    getHeadToHeadRecords(me, friendRows.map((row) => row.profileId)),
  ]);
  for (const friend of friends) friend.duelRecord = records.get(friend.profileId) ?? null;
  return withRecentOpponents(me, { friends, incoming, outgoing });
}

export async function getFriendsOverview(profileId: string): Promise<FriendsOverview> {
  const me = profileId.toLowerCase();
  const supabase = adminClient();

  if (!supabase) {
    const friendRows = await friendRowsFor(me);

    const pending = [...memoryDb.requests.values()]
      .filter((row) => row.status === "pending")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, FRIENDS_PAGE_SIZE);

    return buildFriendsOverview(me, friendRows, pending);
  }

  const [friendRows, requests] = await Promise.all([
    friendRowsFor(me),
    supabase
      .from("friend_requests")
      .select("id, requester_id, addressee_id, created_at")
      .eq("status", "pending")
      .or(`requester_id.eq.${me},addressee_id.eq.${me}`)
      .order("created_at", { ascending: false })
      .limit(FRIENDS_PAGE_SIZE),
  ]);

  if (requests.error) throw new Error(`Could not load your friends: ${requests.error.message}`);

  const pending = (requests.data ?? []).map((row) => ({
    id: String(row.id),
    requesterId: String(row.requester_id),
    addresseeId: String(row.addressee_id),
    createdAt: String(row.created_at),
  }));

  return buildFriendsOverview(me, friendRows, pending);
}

export async function isBlockedEitherWay(x: string, y: string): Promise<boolean> {
  const [a, b] = [x.toLowerCase(), y.toLowerCase()];
  const supabase = adminClient();
  if (!supabase) return memoryBlockExists(a, b);

  const { data, error } = await supabase
    .from("profile_blocks")
    .select("blocker_id")
    .or(`and(blocker_id.eq.${a},blocked_id.eq.${b}),and(blocker_id.eq.${b},blocked_id.eq.${a})`)
    .limit(1);
  if (error) throw new Error(`Could not check block status: ${error.message}`);
  return (data ?? []).length > 0;
}

async function blockedCounterparts(profileId: string): Promise<Set<string>> {
  const me = profileId.toLowerCase();
  const supabase = adminClient();
  if (!supabase) {
    const result = new Set<string>();
    for (const key of memoryDb.blocks) {
      const [blocker, blocked] = key.split(":");
      if (blocker === me) result.add(blocked);
      if (blocked === me) result.add(blocker);
    }
    return result;
  }

  const { data, error } = await supabase
    .from("profile_blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.eq.${me},blocked_id.eq.${me}`);
  if (error) throw new Error(`Could not check block status: ${error.message}`);
  const result = new Set<string>();
  for (const row of data ?? []) {
    const blocker = String(row.blocker_id);
    const blocked = String(row.blocked_id);
    result.add(blocker === me ? blocked : blocker);
  }
  return result;
}

async function areFriends(x: string, y: string): Promise<boolean> {
  const [a, b] = canonicalPair(x, y);
  const supabase = adminClient();
  if (!supabase) return memoryDb.friendships.has(`${a}:${b}`);

  const { data, error } = await supabase
    .from("friendships")
    .select("profile_a")
    .eq("profile_a", a)
    .eq("profile_b", b)
    .limit(1);
  if (error) throw new Error(`Could not check friendship: ${error.message}`);
  return (data ?? []).length > 0;
}

/** These checks are for good error messages. The database decides: a race comes back as a unique violation. */
export async function sendFriendRequest(
  requesterId: string,
  addresseeId: string,
): Promise<SendRequestResult> {
  const requester = requesterId.toLowerCase();
  const addressee = addresseeId.toLowerCase();
  if (requester === addressee) return { status: "self" };

  // The one place an unknown id differs from a real one, which is why the route limits sends so tightly.
  const profiles = await getPublicProfilesByIds([addressee, requester]);
  if (!profiles.has(addressee)) return { status: "unknown_profile" };
  const requesterName = profiles.get(requester)?.displayName ?? "Someone";

  if (await isBlockedEitherWay(requester, addressee)) return { status: "blocked" };
  if (await areFriends(requester, addressee)) return { status: "already_friends" };

  const supabase = adminClient();
  if (!supabase) {
    if (memoryPendingBetween(requester, addressee)) return { status: "already_pending" };
    const id = randomUUID();
    memoryDb.requests.set(id, {
      id,
      requesterId: requester,
      addresseeId: addressee,
      status: "pending",
      createdAt: new Date().toISOString(),
      respondedAt: null,
    });
    await createNotification(addressee, "friend_request_received", { fromProfileId: requester, fromDisplayName: requesterName });
    return { status: "sent", requestId: id };
  }

  const { data, error } = await supabase
    .from("friend_requests")
    .insert({ requester_id: requester, addressee_id: addressee, status: "pending" })
    .select("id")
    .single();

  if (error) {
    if (error.code === UNIQUE_VIOLATION) return { status: "already_pending" };
    throw new Error(`Could not send the friend request: ${error.message}`);
  }
  await createNotification(addressee, "friend_request_received", { fromProfileId: requester, fromDisplayName: requesterName });
  return { status: "sent", requestId: String(data.id) };
}

export async function respondToFriendRequest(
  profileId: string,
  requestId: string,
  action: RespondAction,
): Promise<RespondResult> {
  const me = profileId.toLowerCase();
  const supabase = adminClient();

  if (action === "accept") {
    if (!supabase) {
      const request = memoryDb.requests.get(requestId);
      if (!request || request.status !== "pending" || request.addresseeId !== me) {
        return { status: "not_found" };
      }
      if (memoryBlockExists(request.requesterId, me)) {
        request.status = "declined";
        request.respondedAt = new Date().toISOString();
        return { status: "not_found" };
      }
      const now = new Date().toISOString();
      request.status = "accepted";
      request.respondedAt = now;
      const [a, b] = canonicalPair(request.requesterId, me);
      if (!memoryDb.friendships.has(`${a}:${b}`)) {
        memoryDb.friendships.set(`${a}:${b}`, { profileA: a, profileB: b, createdAt: now });
      }
      const myName = (await getPublicProfilesByIds([me])).get(me)?.displayName ?? "Someone";
      await createNotification(request.requesterId, "friend_request_accepted", { fromProfileId: me, fromDisplayName: myName });
      return { status: "accepted" };
    }

    const { data, error } = await supabase.rpc("accept_friend_request", {
      p_request_id: requestId,
      p_addressee_id: me,
    });
    if (error) throw new Error(`Could not accept the friend request: ${error.message}`);
    if (data !== true) return { status: "not_found" };

    const { data: settledRow } = await supabase
      .from("friend_requests")
      .select("requester_id")
      .eq("id", requestId)
      .maybeSingle();
    if (settledRow) {
      const myName = (await getPublicProfilesByIds([me])).get(me)?.displayName ?? "Someone";
      await createNotification(String(settledRow.requester_id), "friend_request_accepted", { fromProfileId: me, fromDisplayName: myName });
    }
    return { status: "accepted" };
  }

  const settledStatus = action === "decline" ? "declined" : "cancelled";
  const ownerColumn = action === "decline" ? "addressee_id" : "requester_id";

  if (!supabase) {
    const request = memoryDb.requests.get(requestId);
    const owner = action === "decline" ? request?.addresseeId : request?.requesterId;
    if (!request || request.status !== "pending" || owner !== me) return { status: "not_found" };
    request.status = settledStatus;
    request.respondedAt = new Date().toISOString();
    return { status: settledStatus };
  }

  // The status predicate makes this idempotent: a second decline updates nothing.
  const { data, error } = await supabase
    .from("friend_requests")
    .update({ status: settledStatus, responded_at: new Date().toISOString() })
    .eq("id", requestId)
    .eq(ownerColumn, me)
    .eq("status", "pending")
    .select("id");
  if (error) throw new Error(`Could not update the friend request: ${error.message}`);
  return (data ?? []).length > 0 ? { status: settledStatus } : { status: "not_found" };
}

export async function removeFriend(profileId: string, otherId: string): Promise<boolean> {
  const [a, b] = canonicalPair(profileId, otherId);
  if (a === b) return false;

  const supabase = adminClient();
  if (!supabase) return memoryDb.friendships.delete(`${a}:${b}`);

  const { data, error } = await supabase
    .from("friendships")
    .delete()
    .eq("profile_a", a)
    .eq("profile_b", b)
    .select("profile_a");
  if (error) throw new Error(`Could not remove the friend: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Closes any open request between two players, whichever of them sent it. */
async function settlePendingRequests(x: string, y: string, status: "accepted" | "cancelled"): Promise<void> {
  const respondedAt = new Date().toISOString();
  const supabase = adminClient();
  if (!supabase) {
    const request = memoryPendingBetween(x, y);
    if (request) Object.assign(request, { status, respondedAt });
    return;
  }

  const { error } = await supabase
    .from("friend_requests")
    .update({ status, responded_at: respondedAt })
    .eq("status", "pending")
    .or(`and(requester_id.eq.${x},addressee_id.eq.${y}),and(requester_id.eq.${y},addressee_id.eq.${x})`);
  if (error) throw new Error(`Could not clear pending requests: ${error.message}`);
}

export async function blockProfile(blockerId: string, blockedId: string): Promise<boolean> {
  const blocker = blockerId.toLowerCase();
  const blocked = blockedId.toLowerCase();
  if (blocker === blocked) return false;

  const supabase = adminClient();
  if (!supabase) {
    memoryDb.blocks.add(`${blocker}:${blocked}`);
    const [a, b] = canonicalPair(blocker, blocked);
    memoryDb.friendships.delete(`${a}:${b}`);
    await settlePendingRequests(blocker, blocked, "cancelled");
    return true;
  }

  const { error } = await supabase
    .from("profile_blocks")
    .upsert({ blocker_id: blocker, blocked_id: blocked }, { onConflict: "blocker_id,blocked_id" });
  if (error) throw new Error(`Could not block that player: ${error.message}`);

  await removeFriend(blocker, blocked);

  await settlePendingRequests(blocker, blocked, "cancelled");
  return true;
}

export async function unblockProfile(blockerId: string, blockedId: string): Promise<boolean> {
  const blocker = blockerId.toLowerCase();
  const blocked = blockedId.toLowerCase();

  const supabase = adminClient();
  if (!supabase) return memoryDb.blocks.delete(`${blocker}:${blocked}`);

  const { data, error } = await supabase
    .from("profile_blocks")
    .delete()
    .eq("blocker_id", blocker)
    .eq("blocked_id", blocked)
    .select("blocker_id");
  if (error) throw new Error(`Could not unblock that player: ${error.message}`);
  return (data ?? []).length > 0;
}

const INVITE_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const INVITE_CODE_LENGTH = 10;

function generateInviteCode(): string {
  let code = "";
  for (let index = 0; index < INVITE_CODE_LENGTH; index += 1) {
    code += INVITE_CODE_ALPHABET[randomInt(INVITE_CODE_ALPHABET.length)];
  }
  return code;
}

interface FriendInviteCode {
  code: string;
  createdAt: string;
}

async function insertFreshInviteCode(supabase: SupabaseClient, profileId: string): Promise<FriendInviteCode> {
  const attempts = 5;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const code = generateInviteCode();
    const { data, error } = await supabase
      .from("friend_invite_codes")
      .upsert(
        { profile_id: profileId, code, created_at: new Date().toISOString() },
        { onConflict: "profile_id" },
      )
      .select("code, created_at")
      .single();
    if (!error) return { code: String(data.code), createdAt: String(data.created_at) };
    if (error.code !== UNIQUE_VIOLATION) {
      throw new Error(`Could not create your invite code: ${error.message}`);
    }
  }
  throw new Error("Could not create your invite code: ran out of attempts.");
}

export async function getOrCreateFriendInviteCode(profileId: string): Promise<FriendInviteCode> {
  const me = profileId.toLowerCase();
  const supabase = adminClient();

  if (!supabase) {
    let code = memoryDb.inviteCodes.get(me);
    if (!code) {
      code = generateInviteCode();
      memoryDb.inviteCodes.set(me, code);
    }
    return { code, createdAt: new Date().toISOString() };
  }

  const { data, error } = await supabase
    .from("friend_invite_codes")
    .select("code, created_at")
    .eq("profile_id", me)
    .maybeSingle();
  if (error) throw new Error(`Could not load your invite code: ${error.message}`);
  if (data) return { code: String(data.code), createdAt: String(data.created_at) };
  return insertFreshInviteCode(supabase, me);
}

export async function regenerateFriendInviteCode(profileId: string): Promise<FriendInviteCode> {
  const me = profileId.toLowerCase();
  const supabase = adminClient();

  if (!supabase) {
    const code = generateInviteCode();
    memoryDb.inviteCodes.set(me, code);
    return { code, createdAt: new Date().toISOString() };
  }

  return insertFreshInviteCode(supabase, me);
}

type RedeemInviteCodeResult =
  | { status: "friended"; profileId: string }
  | { status: "already_friends"; profileId: string }
  | { status: "blocked" }
  | { status: "self" }
  | { status: "invalid_code" };

export async function redeemFriendInviteCode(
  profileId: string,
  rawCode: string,
): Promise<RedeemInviteCodeResult> {
  const me = profileId.toLowerCase();
  const code = rawCode.trim().toUpperCase();
  const supabase = adminClient();

  if (!supabase) {
    const owner = [...memoryDb.inviteCodes.entries()].find(([, owned]) => owned === code)?.[0];
    if (!owner) return { status: "invalid_code" };
    if (owner === me) return { status: "self" };
    if (memoryBlockExists(me, owner)) return { status: "blocked" };
    const [a, b] = canonicalPair(me, owner);
    if (memoryDb.friendships.has(`${a}:${b}`)) return { status: "already_friends", profileId: owner };
    memoryDb.friendships.set(`${a}:${b}`, { profileA: a, profileB: b, createdAt: new Date().toISOString() });
    await settlePendingRequests(me, owner, "accepted");
    const myName = (await getPublicProfilesByIds([me])).get(me)?.displayName ?? "Someone";
    await createNotification(owner, "friend_request_accepted", { fromProfileId: me, fromDisplayName: myName });
    return { status: "friended", profileId: owner };
  }

  const { data: row, error } = await supabase
    .from("friend_invite_codes")
    .select("profile_id")
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error(`Could not look up that code: ${error.message}`);
  if (!row) return { status: "invalid_code" };
  const owner = String(row.profile_id);

  if (owner === me) return { status: "self" };
  if (await isBlockedEitherWay(me, owner)) return { status: "blocked" };
  if (await areFriends(me, owner)) return { status: "already_friends", profileId: owner };

  const [a, b] = canonicalPair(me, owner);
  const { error: insertError } = await supabase.from("friendships").insert({ profile_a: a, profile_b: b });
  // A race landed the same pair first. The friendship exists, which is what this call promises.
  if (insertError && insertError.code !== UNIQUE_VIOLATION) {
    throw new Error(`Could not add that friend: ${insertError.message}`);
  }
  await settlePendingRequests(me, owner, "accepted");
  const myName = (await getPublicProfilesByIds([me])).get(me)?.displayName ?? "Someone";
  await createNotification(owner, "friend_request_accepted", { fromProfileId: me, fromDisplayName: myName });
  return { status: "friended", profileId: owner };
}
