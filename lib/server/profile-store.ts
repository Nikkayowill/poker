import "server-only";
import { displayFreeAccess, stackAcresFree } from "./stackacres-launch";
import { cleanDisplayName, isReservedDisplayName } from "@/lib/profile/display-name";
import { randomUUID } from "crypto";
import { avatarPresets, profileAccents } from "@/lib/profile/types";
import type { AvatarPreset, PlayerProfile, ProfileUpdate, PublicProfileSummary } from "@/lib/profile/types";
import { defaultEquipped, normalizeEquipped, type EquippedCosmetics } from "@/lib/cosmetics/catalog";
import { BACKSTOP_COOLDOWN_MS, BACKSTOP_GRANT } from "@/lib/profile/backstop";
import { isSameUtcDay } from "@/lib/profile/daily-gold";
import { adminClient } from "./supabase-admin";
import { ArcadeRequestError } from "./arcade-request";
import { SAVE_GONE_REASON } from "@/lib/stackacres/save-visit";
import { type FarmTarget, currentStackAcresSaveSlot, farmProfileIdForRequest } from "./stackacres-save-slot-context";
import {
  activateStackAcresSaveSlot,
  deleteStackAcresSaveSlot,
  listStackAcresSaveSlots,
  readStackAcresSaveSlotFarm,
  touchStackAcresSaveSlot,
} from "./stackacres-save-slot-store";
import { markHeartbeatWritten, touchSession } from "./session-heartbeat";

// isRegistered is derived from userId, so the two cannot drift.
interface StoredProfile extends Omit<PlayerProfile, "isRegistered"> {
  avatarPath: string | null;
  lastBackstopAt: string | null;
  /** Owning auth account, or null while this is still a guest profile. */
  userId: string | null;
  /** Admin-only moderation fields, never present in publicProfile()'s shape. */
  banned: boolean;
  lastSeenIp: string | null;
  stackacresAccess: boolean;
  /** Seconds the farm has been open, for the refund rule. Admin-only. */
  stackacresPlaySeconds: number;
  stackacresLastPingAt: string | null;
  adminBadge: boolean;
}

export type AdminProfileSummary = PlayerProfile & {
  banned: boolean;
  lastSeenIp: string | null;
  stackacresPlaySeconds: number;
};

function adminProfileView(profile: StoredProfile): AdminProfileSummary {
  return {
    ...profileFields(profile),
    stackacresAccess: profile.stackacresAccess,
    banned: profile.banned,
    lastSeenIp: profile.lastSeenIp,
    stackacresPlaySeconds: profile.stackacresPlaySeconds,
  };
}

declare global {
  var __riverRoomProfiles: Map<string, StoredProfile> | undefined;
  var __riverGoldLedger: Map<string, { profileId: string; amount: number; kind: "debit" | "credit"; reason: string; at: string }> | undefined;
  var __riverStackAcresFarmProfileOwners: Map<string, string> | undefined;
}

const memoryProfiles = globalThis.__riverRoomProfiles ?? new Map<string, StoredProfile>();
globalThis.__riverRoomProfiles = memoryProfiles;
const farmProfileOwners = globalThis.__riverStackAcresFarmProfileOwners ?? new Map<string, string>();
globalThis.__riverStackAcresFarmProfileOwners = farmProfileOwners;

function goldOwnerProfileId(profileId: string): string {
  return farmProfileOwners.get(profileId) ?? profileId;
}

const memoryGoldLedger = globalThis.__riverGoldLedger
  ?? new Map<string, { profileId: string; amount: number; kind: "debit" | "credit"; reason: string; at: string }>();
globalThis.__riverGoldLedger = memoryGoldLedger;

function initials(displayName: string) {
  return displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

const STARTING_GOLD = 2000;
const SIGNUP_GOLD_TARGET = 10000;
export const DAILY_GOLD_GRANT = 1000;

async function publicProfile(profile: StoredProfile): Promise<PlayerProfile> {
  const fields = profileFields(profile);
  if (fields.stackacresAccess || !(await displayFreeAccess())) return fields;
  return { ...fields, stackacresAccess: true, stackacresFree: true };
}

function profileFields(profile: StoredProfile): PlayerProfile {
  return {
    id: profile.id,
    displayName: profile.displayName,
    initials: profile.initials,
    avatarUrl: profile.avatarUrl,
    avatarPreset: profile.avatarPreset,
    equipped: profile.equipped,
    accent: profile.accent,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
    goldBalance: profile.goldBalance,
    unlimitedGold: profile.unlimitedGold,
    lastDailyClaimAt: profile.lastDailyClaimAt,
    lastBackstopAt: profile.lastBackstopAt,
    isRegistered: profile.userId !== null,
    stackacresAccess: profile.stackacresAccess,
    adminBadge: profile.adminBadge,
    onboardingTourCompletedAt: profile.onboardingTourCompletedAt,
  };
}

function otherPlayerSummary(profile: StoredProfile): PublicProfileSummary {
  return {
    id: profile.id,
    displayName: profile.displayName,
    initials: profile.initials,
    avatarUrl: profile.avatarUrl,
    avatarPreset: profile.avatarPreset,
    avatarCosmetic: profile.equipped.avatar2d,
    accent: profile.accent,
  };
}

function defaultProfile(displayName = "Player"): StoredProfile {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    displayName,
    initials: initials(displayName),
    avatarUrl: null,
    avatarPath: null,
    avatarPreset: "ace",
    equipped: defaultEquipped,
    accent: "#e7c66a",
    createdAt: now,
    updatedAt: now,
    goldBalance: STARTING_GOLD,
    unlimitedGold: false,
    lastDailyClaimAt: null,
    userId: null,
    banned: false,
    lastSeenIp: null,
    stackacresAccess: false,
    stackacresPlaySeconds: 0,
    stackacresLastPingAt: null,
    adminBadge: false,
    lastBackstopAt: null,
    onboardingTourCompletedAt: null,
  };
}

function fromRow(row: Record<string, unknown>): StoredProfile {
  return {
    id: String(row.id),
    displayName: String(row.display_name),
    initials: String(row.initials),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    avatarPath: row.avatar_path ? String(row.avatar_path) : null,
    avatarPreset: String(row.avatar_preset) as AvatarPreset,
    equipped: normalizeEquipped(row.equipped),
    accent: String(row.accent),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    goldBalance: Number(row.gold_balance),
    unlimitedGold: Boolean(row.unlimited_gold),
    lastDailyClaimAt: row.last_daily_claim_at ? String(row.last_daily_claim_at) : null,
    userId: row.user_id ? String(row.user_id) : null,
    banned: Boolean(row.banned),
    lastSeenIp: row.last_seen_ip ? String(row.last_seen_ip) : null,
    stackacresAccess: Boolean(row.homestead_access),
    stackacresPlaySeconds: Number(row.homestead_play_seconds ?? 0),
    stackacresLastPingAt: row.homestead_last_ping_at ? String(row.homestead_last_ping_at) : null,
    adminBadge: Boolean(row.admin_badge),
    lastBackstopAt: row.last_backstop_at ? String(row.last_backstop_at) : null,
    onboardingTourCompletedAt: row.onboarding_tour_completed_at
      ? String(row.onboarding_tour_completed_at)
      : null,
  };
}

function startingDisplayName(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const cleaned = cleanDisplayName(name);
  return cleaned && !isReservedDisplayName(cleaned) ? cleaned : undefined;
}

export function setEquippedInMemory(token: string, equipped: EquippedCosmetics, now: string): void {
  const current = memoryProfiles.get(token);
  if (!current) return;
  memoryProfiles.set(token, { ...current, equipped, updatedAt: now });
}

async function ensureBaseProfile(token: string, preferredName?: string): Promise<PlayerProfile> {
  const startingName = startingDisplayName(preferredName);
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryProfiles.get(token);
    if (current) return publicProfile(current);
    const created = defaultProfile(startingName);
    memoryProfiles.set(token, created);
    return publicProfile(created);
  }

  // Read before write: an existing profile proves its player_sessions row exists (profiles.session_token is a
  // foreign key).
  const { data: existing, error: readError } = await supabase
    .from("profiles")
    .select("*")
    .eq("session_token", token)
    .maybeSingle();
  if (readError) throw new Error(`Could not load profile: ${readError.message}`);
  if (existing) {
    await touchSession(token);
    return publicProfile(fromRow(existing));
  }

  const displayName = startingName ?? "Player";
  const { error: sessionError } = await supabase.from("player_sessions").upsert(
    { token, display_name: displayName, last_seen_at: new Date().toISOString() },
    { onConflict: "token", ignoreDuplicates: true },
  );
  if (sessionError) throw new Error(`Could not initialize profile: ${sessionError.message}`);
  markHeartbeatWritten(token, Date.now());

  const profile = defaultProfile(displayName);
  const { data, error } = await supabase
    .from("profiles")
    .insert({
      session_token: token,
      display_name: profile.displayName,
      initials: profile.initials,
      avatar_preset: profile.avatarPreset,
      accent: profile.accent,
    })
    .select("*")
    .single();
  if (error) {
    // Somebody else created this session's profile between the read and this insert: read the winner's row.
    if (error.code === "23505") {
      const { data: raced, error: racedError } = await supabase
        .from("profiles")
        .select("*")
        .eq("session_token", token)
        .maybeSingle();
      if (racedError) throw new Error(`Could not load profile: ${racedError.message}`);
      if (raced) return publicProfile(fromRow(raced));
    }
    throw new Error(`Could not create profile: ${error.message}`);
  }
  return publicProfile(fromRow(data));
}

/** Slot 1 keeps the player's own id, so farms from before save slots still load. */
export async function ensureProfile(token: string, preferredName?: string): Promise<PlayerProfile> {
  const owner = await ensureBaseProfile(token, preferredName);
  const slot = currentStackAcresSaveSlot();
  if (!slot) return owner;
  const farmProfileId = await farmProfileIdForRequest(() => farmProfileIdOf(owner.id, slot));
  return { ...owner, id: farmProfileId };
}

async function farmProfileIdOf(ownerProfileId: string, { slot, generation }: FarmTarget): Promise<string> {
  const found = await readStackAcresSaveSlotFarm(ownerProfileId, slot, generation);
  if (!found) throw new ArcadeRequestError<never, typeof SAVE_GONE_REASON>(FARM_SAVE_GONE, 409, { reason: SAVE_GONE_REASON });
  if (found !== ownerProfileId) farmProfileOwners.set(found, ownerProfileId);
  return found;
}

export async function ensurePlayerAndFarmSave(token: string, slot: FarmTarget): Promise<{ player: PlayerProfile; farmProfileId: string }> {
  const player = await ensureBaseProfile(token);
  const farmProfileId = await farmProfileIdOf(player.id, slot);
  return { player, farmProfileId };
}

export const FARM_SAVE_GONE = "That farm save is gone. Go back to the title screen and pick a farm.";

export async function touchFarmSave(token: string, { slot, generation }: FarmTarget): Promise<boolean | null> {
  const owner = await ensureBaseProfile(token);
  return touchStackAcresSaveSlot(owner.id, slot, generation);
}

export async function listFarmSaves(token: string) {
  const owner = await ensureBaseProfile(token);
  return listStackAcresSaveSlots(owner.id);
}

export async function deleteFarmSave(token: string, slot: number, expectedFarmRevision: number, generation: string) {
  const owner = await ensureBaseProfile(token);
  return deleteStackAcresSaveSlot(owner.id, slot, expectedFarmRevision, generation);
}

export async function selectFarmSave(token: string, slot: number, generation: string, name?: string): Promise<string | null> {
  const owner = await ensureBaseProfile(token);
  const farmProfileId = await activateStackAcresSaveSlot(owner.id, slot, generation, name);
  if (!farmProfileId) return null;
  if (farmProfileId !== owner.id) farmProfileOwners.set(farmProfileId, owner.id);
  return farmProfileId;
}

/** Reads without creating: a cookie is client supplied, so an unknown token must not become a new identity. */
export async function findProfileBySessionToken(token: string): Promise<PlayerProfile | null> {
  if (!token) return null;

  const supabase = adminClient();
  if (!supabase) {
    const profile = memoryProfiles.get(token);
    return profile ? publicProfile(profile) : null;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("session_token", token)
    .maybeSingle();
  if (error) throw new Error(`Could not validate profile session: ${error.message}`);
  return data ? publicProfile(fromRow(data)) : null;
}

export async function updateProfile(token: string, update: ProfileUpdate): Promise<PlayerProfile> {
  const validPreset = avatarPresets.some((preset) => preset.id === update.avatarPreset);
  const validAccent = profileAccents.includes(update.accent as (typeof profileAccents)[number]);
  if (!validPreset || !validAccent) throw new Error("That profile style is not available.");
  const displayName = cleanDisplayName(update.displayName);
  if (!displayName) throw new Error("Choose a valid name.");
  // Only the admin-badge holder may use a name that passes for the team.
  if (isReservedDisplayName(displayName) && !(await ensureProfile(token)).adminBadge) {
    throw new Error("That name is reserved.");
  }
  const now = new Date().toISOString();
  const supabase = adminClient();

  if (!supabase) {
    const current = memoryProfiles.get(token) ?? defaultProfile(displayName);
    const next: StoredProfile = {
      ...current,
      displayName,
      initials: initials(displayName),
      avatarPreset: update.avatarPreset,
      accent: update.accent,
      avatarUrl: update.clearUpload ? null : current.avatarUrl,
      avatarPath: update.clearUpload ? null : current.avatarPath,
      updatedAt: now,
    };
    memoryProfiles.set(token, next);
    return publicProfile(next);
  }

  await ensureProfile(token, displayName);
  const { data: previous } = update.clearUpload
    ? await supabase
        .from("profiles")
        .select("avatar_path")
        .eq("session_token", token)
        .single()
    : { data: null };
  const { data, error } = await supabase
    .from("profiles")
    .update({
      display_name: displayName,
      initials: initials(displayName),
      avatar_preset: update.avatarPreset,
      accent: update.accent,
      ...(update.clearUpload ? { avatar_url: null, avatar_path: null } : {}),
      updated_at: now,
    })
    .eq("session_token", token)
    .select("*")
    .single();
  if (error) throw new Error(`Could not save profile: ${error.message}`);
  await supabase
    .from("player_sessions")
    .update({ display_name: displayName, last_seen_at: now })
    .eq("token", token);
  if (update.clearUpload && previous?.avatar_path) {
    await supabase.storage.from("avatars").remove([String(previous.avatar_path)]);
  }
  return publicProfile(fromRow(data));
}

export async function saveAvatar(
  token: string,
  bytes: Uint8Array,
  contentType: string,
  extension: string,
): Promise<PlayerProfile> {
  await ensureProfile(token);
  const now = new Date().toISOString();
  const supabase = adminClient();
  if (!supabase) {
    const stored = memoryProfiles.get(token)!;
    stored.avatarUrl = `data:${contentType};base64,${Buffer.from(bytes).toString("base64")}`;
    stored.avatarPath = "memory";
    stored.updatedAt = now;
    return publicProfile(stored);
  }

  const { data: previous } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("session_token", token)
    .single();
  // This path is public, so it must never hold the session token.
  const path = `${randomUUID()}/avatar.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(path, bytes, { contentType, upsert: false, cacheControl: "3600" });
  if (uploadError) throw new Error(`Could not upload avatar: ${uploadError.message}`);
  const { data: publicUrl } = supabase.storage.from("avatars").getPublicUrl(path);

  const { data, error } = await supabase
    .from("profiles")
    .update({ avatar_url: publicUrl.publicUrl, avatar_path: path, updated_at: now })
    .eq("session_token", token)
    .select("*")
    .single();
  if (error) {
    await supabase.storage.from("avatars").remove([path]);
    throw new Error(`Could not attach avatar: ${error.message}`);
  }

  const oldPath = previous?.avatar_path ? String(previous.avatar_path) : null;
  const stored = fromRow(data);
  if (oldPath && oldPath !== path) await supabase.storage.from("avatars").remove([oldPath]);
  return publicProfile(stored);
}

/**
 * No-op for `unlimitedGold`; throws when the balance is short. One guarded UPDATE, so concurrent spends cannot
 * both pass a stale balance check.
 */
export async function spendGold(token: string, amount: number): Promise<PlayerProfile> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Invalid Gold amount.");
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryProfiles.get(token);
    if (!current) throw new Error("Profile not found.");
    if (!current.unlimitedGold && current.goldBalance < amount) throw new Error("Not enough Gold.");
    const next: StoredProfile = {
      ...current,
      goldBalance: current.unlimitedGold ? current.goldBalance : current.goldBalance - amount,
      updatedAt: new Date().toISOString(),
    };
    memoryProfiles.set(token, next);
    return publicProfile(next);
  }

  const { data, error } = await supabase.rpc("spend_gold", { p_token: token, p_amount: amount }).single();
  if (error) throw new Error(`Could not spend Gold: ${error.message}`);
  const result = data as { success: boolean; gold_balance: number } | null;
  if (!result?.success) throw new Error("Not enough Gold.");
  const { data: row, error: readError } = await supabase
    .from("profiles")
    .select("*")
    .eq("session_token", token)
    .single();
  if (readError) throw new Error(`Could not load profile: ${readError.message}`);
  return publicProfile(fromRow(row));
}

/** Returns Gold to a player. A locked RPC, so concurrent credits cannot overwrite each other. */
export async function creditGold(token: string, amount: number): Promise<PlayerProfile> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Invalid Gold amount.");
  const now = new Date().toISOString();
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryProfiles.get(token);
    if (!current) throw new Error("Profile not found.");
    if (current.unlimitedGold) return publicProfile(current);
    const next: StoredProfile = { ...current, goldBalance: current.goldBalance + amount, updatedAt: now };
    memoryProfiles.set(token, next);
    return publicProfile(next);
  }

  const { data, error } = await supabase.rpc("credit_gold", { p_token: token, p_amount: amount }).single();
  if (error) throw new Error(`Could not credit Gold: ${error.message}`);
  const result = data as { success: boolean; gold_balance: number } | null;
  if (!result?.success) throw new Error("Profile not found.");
  const { data: row, error: readError } = await supabase
    .from("profiles")
    .select("*")
    .eq("session_token", token)
    .single();
  if (readError) throw new Error(`Could not load profile: ${readError.message}`);
  return publicProfile(fromRow(row));
}

/** Once per UTC day; throws if already claimed. The caller applies the streak multiplier to `amount`. */
export async function claimDailyGold(
  token: string,
  amount: number = DAILY_GOLD_GRANT,
): Promise<PlayerProfile> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Invalid daily grant.");
  const supabase = adminClient();
  const now = new Date();
  if (!supabase) {
    const current = memoryProfiles.get(token);
    if (!current) throw new Error("Profile not found.");
    // Registered players only: a guest could clear the cookie and claim again.
    if (!current.userId) throw new Error("Save your progress to claim daily Gold.");
    if (current.lastDailyClaimAt && isSameUtcDay(new Date(current.lastDailyClaimAt), now)) {
      throw new Error("You already claimed your daily Gold today.");
    }
    const next: StoredProfile = {
      ...current,
      goldBalance: current.goldBalance + amount,
      lastDailyClaimAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    memoryProfiles.set(token, next);
    return publicProfile(next);
  }

  const { data: gate, error: gateError } = await supabase
    .from("profiles")
    .select("user_id")
    .eq("session_token", token)
    .single();
  if (gateError) throw new Error("Profile not found.");
  if (!gate.user_id) throw new Error("Save your progress to claim daily Gold.");

  const { data, error } = await supabase
    .rpc("claim_daily_gold", { p_token: token, p_amount: amount })
    .single();
  if (error) throw new Error(`Could not claim Gold: ${error.message}`);
  const result = data as { gold_balance: number; claimed: boolean } | null;
  if (!result?.claimed) throw new Error("You already claimed your daily Gold today.");
  const { data: row, error: readError } = await supabase
    .from("profiles")
    .select("*")
    .eq("session_token", token)
    .single();
  if (readError) throw new Error(`Could not load profile: ${readError.message}`);
  return publicProfile(fromRow(row));
}

const BALANCE_WRITE_ATTEMPTS = 5;

/**
 * Idempotent for the same account, and refuses to re-point a profile at another one, which would hand over its
 * balance.
 */
export async function linkProfileToUser(token: string, userId: string): Promise<PlayerProfile> {
  const now = new Date().toISOString();
  const supabase = adminClient();

  if (!supabase) {
    const current = memoryProfiles.get(token);
    if (!current) throw new Error("Profile not found.");
    if (current.userId && current.userId !== userId) {
      throw new Error("This profile already belongs to another account.");
    }
    // Fires once, on the change from guest to registered.
    const isFirstLink = current.userId === null;
    const goldBalance = isFirstLink ? Math.max(current.goldBalance, SIGNUP_GOLD_TARGET) : current.goldBalance;
    const next: StoredProfile = { ...current, userId, goldBalance, updatedAt: now };
    memoryProfiles.set(token, next);
    return publicProfile(next);
  }

  for (let attempt = 0; attempt < BALANCE_WRITE_ATTEMPTS; attempt += 1) {
    const { data: row, error: readError } = await supabase
      .from("profiles")
      .select("*")
      .eq("session_token", token)
      .single();
    if (readError) throw new Error("Profile not found.");
    const current = fromRow(row);
    if (current.userId === userId) return publicProfile(current);
    if (current.userId) throw new Error("This profile already belongs to another account.");

    // Matching the balance just read stops this write from undoing a spend or a credit that landed in between.
    const { data, error } = await supabase
      .from("profiles")
      .update({ user_id: userId, gold_balance: Math.max(current.goldBalance, SIGNUP_GOLD_TARGET), updated_at: now })
      .eq("session_token", token)
      .is("user_id", null)
      .eq("gold_balance", current.goldBalance)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(`Could not link your account: ${error.message}`);
    if (data) return publicProfile(fromRow(data));
  }
  throw new Error("Could not link your account. Try again.");
}

/** Returns the session token too, so a returning player's browser can be pointed back at their profile. */
export async function findSessionByUserId(
  userId: string,
): Promise<{ token: string; profile: PlayerProfile } | null> {
  const supabase = adminClient();

  if (!supabase) {
    const entry = [...memoryProfiles.entries()].find(([, stored]) => stored.userId === userId);
    return entry ? { token: entry[0], profile: await publicProfile(entry[1]) } : null;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not look up your account: ${error.message}`);
  if (!data) return null;
  return { token: String(data.session_token), profile: await publicProfile(fromRow(data)) };
}

export async function claimBackstopGold(token: string, threshold: number): Promise<PlayerProfile> {
  const now = new Date();
  const supabase = adminClient();

  const eligible = (balance: number, unlimited: boolean, lastAt: string | null) => {
    if (unlimited) throw new Error("You have unlimited Gold.");
    if (balance >= threshold) throw new Error("You still have enough Gold to sit down.");
    if (lastAt && now.getTime() - Date.parse(lastAt) < BACKSTOP_COOLDOWN_MS) {
      throw new Error("You've already had a top-up recently. Try again later.");
    }
  };

  if (!supabase) {
    const current = memoryProfiles.get(token);
    if (!current) throw new Error("Profile not found.");
    eligible(current.goldBalance, current.unlimitedGold, current.lastBackstopAt);
    const next: StoredProfile = {
      ...current,
      goldBalance: current.goldBalance + BACKSTOP_GRANT,
      lastBackstopAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    memoryProfiles.set(token, next);
    return publicProfile(next);
  }

  for (let attempt = 0; attempt < BALANCE_WRITE_ATTEMPTS; attempt += 1) {
    const { data: row, error: readError } = await supabase
      .from("profiles")
      .select("*")
      .eq("session_token", token)
      .single();
    if (readError) throw new Error("Profile not found.");
    const current = fromRow(row);
    // Rechecked on every try, so of two requests at once the second one meets the cooldown.
    eligible(current.goldBalance, current.unlimitedGold, current.lastBackstopAt);

    const write = supabase
      .from("profiles")
      .update({
        gold_balance: current.goldBalance + BACKSTOP_GRANT,
        last_backstop_at: now.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq("session_token", token)
      .eq("gold_balance", current.goldBalance);
    const { data, error } = await (current.lastBackstopAt
      ? write.eq("last_backstop_at", current.lastBackstopAt)
      : write.is("last_backstop_at", null)
    ).select("*").maybeSingle();
    if (error) throw new Error("Could not add your top-up. Try again.");
    if (data) return publicProfile(fromRow(data));
  }
  throw new Error("Could not add your top-up. Try again.");
}

export async function getPublicProfilesByIds(ids: string[]): Promise<Map<string, PublicProfileSummary>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const supabase = adminClient();
  if (!supabase) {
    const byId = new Map([...memoryProfiles.values()].map((profile) => [profile.id, profile]));
    return new Map(
      unique.flatMap((id) => {
        const profile = byId.get(id);
        return profile ? [[id, otherPlayerSummary(profile)] as const] : [];
      }),
    );
  }
  const { data, error } = await supabase.from("profiles").select("*").in("id", unique);
  if (error) throw new Error(`Could not load profiles: ${error.message}`);
  return new Map((data ?? []).map((row) => [String(row.id), otherPlayerSummary(fromRow(row))]));
}

export async function getProfileById(profileId: string): Promise<PlayerProfile | null> {
  const supabase = adminClient();
  if (!supabase) {
    const found = [...memoryProfiles.values()].find((profile) => profile.id === profileId);
    return found ? publicProfile(found) : null;
  }
  const { data, error } = await supabase.from("profiles").select("*").eq("id", profileId).maybeSingle();
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  return data ? publicProfile(fromRow(data)) : null;
}

const LIST_PROFILES_PAGE_SIZE = 1000;
const LIST_PROFILES_MAX_PAGES = 500;

export async function listProfiles(): Promise<AdminProfileSummary[]> {
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryProfiles.values()]
      .map(adminProfileView)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  }

  const all: AdminProfileSummary[] = [];
  let cursor: { createdAt: string; id: string } | null = null;
  for (let page = 0; page < LIST_PROFILES_MAX_PAGES; page += 1) {
    let query = supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(LIST_PROFILES_PAGE_SIZE);
    if (cursor) {
      query = query.or(
        `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`,
      );
    }
    const { data, error } = await query;
    if (error) throw new Error(`Could not list profiles: ${error.message}`);
    const rows = data ?? [];
    all.push(...rows.map((row) => adminProfileView(fromRow(row))));
    if (rows.length < LIST_PROFILES_PAGE_SIZE) break;
    const last = rows[rows.length - 1];
    cursor = { createdAt: String(last.created_at), id: String(last.id) };
  }
  return all;
}

export async function stackAcresActionGate(
  token: string,
): Promise<{ access: boolean; banned: boolean }> {
  const supabase = adminClient();
  if (!supabase) {
    const stored = memoryProfiles.get(token);
    return { access: await stackAcresFree() || (stored?.stackacresAccess ?? false), banned: stored?.banned ?? false };
  }
  const [free, { data, error }] = await Promise.all([
    stackAcresFree(),
    supabase.from("profiles").select("homestead_access, banned").eq("session_token", token).maybeSingle(),
  ]);
  if (error) throw new Error(`Could not check StackAcres access: ${error.message}`);
  return { access: free || Boolean(data?.homestead_access), banned: Boolean(data?.banned) };
}

export async function isBanned(token: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) return memoryProfiles.get(token)?.banned ?? false;
  const { data, error } = await supabase
    .from("profiles")
    .select("banned")
    .eq("session_token", token)
    .maybeSingle();
  if (error) throw new Error(`Could not check profile status: ${error.message}`);
  return Boolean(data?.banned);
}

async function setProfileFlag<K extends keyof StoredProfile>(
  profileId: string,
  memoryField: K,
  value: StoredProfile[K],
  column: string,
  errorLabel: string,
): Promise<void> {
  const supabase = adminClient();
  const now = new Date().toISOString();
  if (!supabase) {
    const entry = [...memoryProfiles.entries()].find(([, stored]) => stored.id === profileId);
    if (!entry) throw new Error("Profile not found.");
    const [token, current] = entry;
    memoryProfiles.set(token, { ...current, [memoryField]: value, updatedAt: now });
    return;
  }
  const { data, error } = await supabase
    .from("profiles")
    .update({ [column]: value, updated_at: now })
    .eq("id", profileId)
    .select("id");
  if (error) throw new Error(`Could not update ${errorLabel}: ${error.message}`);
  if (!data || data.length === 0) throw new Error("Profile not found.");
}

export async function banProfile(profileId: string, banned: boolean): Promise<void> {
  return setProfileFlag(profileId, "banned", banned, "banned", "ban status");
}

export async function hasStackAcresAccess(token: string): Promise<boolean> {
  if (await stackAcresFree()) return true;
  const supabase = adminClient();
  if (!supabase) return memoryProfiles.get(token)?.stackacresAccess ?? false;
  const { data, error } = await supabase
    .from("profiles")
    .select("homestead_access")
    .eq("session_token", token)
    .maybeSingle();
  if (error) throw new Error(`Could not check StackAcres access: ${error.message}`);
  return Boolean(data?.homestead_access);
}

/** Memory-mode twin of the add_stackacres_playtime function. Null when the token has no farm access. */
export async function addMemoryPlaytime(token: string, nowMs: number, maxGapSeconds: number): Promise<number | null> {
  const profile = memoryProfiles.get(token);
  if (!profile || !(await stackAcresFree() || profile.stackacresAccess)) return null;
  if (profile.stackacresLastPingAt) {
    const gap = (nowMs - Date.parse(profile.stackacresLastPingAt)) / 1000;
    if (gap >= 0 && gap <= maxGapSeconds) profile.stackacresPlaySeconds += Math.floor(gap);
  }
  profile.stackacresLastPingAt = new Date(nowMs).toISOString();
  return profile.stackacresPlaySeconds;
}

export async function setStackAcresAccess(profileId: string, allowed: boolean): Promise<void> {
  return setProfileFlag(profileId, "stackacresAccess", allowed, "homestead_access", "StackAcres access");
}

export async function setAdminBadge(profileId: string, shown: boolean): Promise<void> {
  return setProfileFlag(profileId, "adminBadge", shown, "admin_badge", "the admin tag");
}

/**
 * Up to 1,000 at once, atomically. Game seats and Stripe payments are kept but detached; cosmetics, stats and
 * legal acceptances go with the profile.
 */
export async function deleteProfiles(profileIds: string[]): Promise<string[]> {
  const uniqueIds = [...new Set(profileIds)];
  if (uniqueIds.length === 0) throw new Error("Choose at least one profile.");
  if (uniqueIds.length > 1000) throw new Error("Delete at most 1,000 profiles at once.");

  const supabase = adminClient();
  if (!supabase) {
    const requested = new Set(uniqueIds);
    const deleted: string[] = [];
    for (const [token, stored] of memoryProfiles.entries()) {
      if (!requested.has(stored.id)) continue;
      memoryProfiles.delete(token);
      deleted.push(stored.id);
    }
    return deleted;
  }

  // Read avatar paths before the rows go. Object cleanup is best-effort: a missing image must not report a deleted
  // profile as failed.
  const { data: candidates, error: candidateError } = await supabase
    .from("profiles")
    .select("id, avatar_path")
    .in("id", uniqueIds);
  if (candidateError) throw new Error(`Could not prepare profile deletion: ${candidateError.message}`);

  const { data, error } = await supabase.rpc("delete_profiles", {
    p_profile_ids: uniqueIds,
  });
  if (error) throw new Error(`Could not delete profiles: ${error.message}`);

  const deletedIds = Array.isArray(data) ? data.map(String) : [];
  const deletedSet = new Set(deletedIds);
  const avatarPaths = (candidates ?? [])
    .filter((row) => deletedSet.has(String(row.id)) && row.avatar_path)
    .map((row) => String(row.avatar_path));
  if (avatarPaths.length > 0) {
    await supabase.storage.from("avatars").remove(avatarPaths);
  }
  return deletedIds;
}

/** For spotting several accounts played from one address. */
export async function recordSeenIp(token: string, ip: string): Promise<void> {
  const supabase = adminClient();
  const now = new Date().toISOString();
  if (!supabase) {
    const current = memoryProfiles.get(token);
    if (!current) return;
    memoryProfiles.set(token, { ...current, lastSeenIp: ip, updatedAt: now });
    return;
  }
  await supabase
    .from("profiles")
    .update({ last_seen_ip: ip, updated_at: now })
    .eq("session_token", token);
}

/** Admin correction, clamped at 0. Skips spendGold's unlimited and insufficient-funds checks. */
export async function adjustGold(profileId: string, delta: number): Promise<PlayerProfile> {
  profileId = goldOwnerProfileId(profileId);
  if (!Number.isInteger(delta) || delta === 0) throw new Error("Invalid Gold adjustment.");
  const now = new Date().toISOString();
  const supabase = adminClient();
  if (!supabase) {
    const entry = [...memoryProfiles.entries()].find(([, stored]) => stored.id === profileId);
    if (!entry) throw new Error("Profile not found.");
    const [token, current] = entry;
    const next: StoredProfile = {
      ...current,
      goldBalance: Math.max(0, current.goldBalance + delta),
      updatedAt: now,
    };
    memoryProfiles.set(token, next);
    return publicProfile(next);
  }

  const { data: rpcData, error: rpcError } = await supabase
    .rpc("adjust_gold_by_profile", { p_profile_id: profileId, p_delta: delta })
    .single();
  if (rpcError) throw new Error(`Could not adjust Gold: ${rpcError.message}`);
  const result = rpcData as { success: boolean; gold_balance: number } | null;
  if (!result?.success) throw new Error("Profile not found.");

  const { data, error } = await supabase.from("profiles").select("*").eq("id", profileId).single();
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  return publicProfile(fromRow(data));
}

/** Null when the balance will not cover it. */
export async function spendGoldByProfile(
  profileId: string,
  amount: number,
): Promise<PlayerProfile | null> {
  profileId = goldOwnerProfileId(profileId);
  if (!(await debitGoldByProfile(profileId, amount))) return null;
  const supabase = adminClient();
  if (!supabase) {
    const stored = [...memoryProfiles.values()].find((candidate) => candidate.id === profileId);
    return stored ? publicProfile(stored) : null;
  }

  const { data: row, error: readError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", profileId)
    .single();
  if (readError) throw new Error(`Could not load profile: ${readError.message}`);
  return publicProfile(fromRow(row));
}

/**
 * The debit alone. Use this when a refund must happen exactly when Gold moved: spendGoldByProfile's later profile
 * read can fail with the Gold already gone.
 */
export async function debitGoldByProfile(profileId: string, amount: number): Promise<boolean> {
  profileId = goldOwnerProfileId(profileId);
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Invalid Gold amount.");
  const supabase = adminClient();
  if (!supabase) {
    const entry = [...memoryProfiles.entries()].find(([, stored]) => stored.id === profileId);
    if (!entry) return false;
    const [token, current] = entry;
    if (!current.unlimitedGold && current.goldBalance < amount) return false;
    memoryProfiles.set(token, {
      ...current,
      goldBalance: current.unlimitedGold ? current.goldBalance : current.goldBalance - amount,
      updatedAt: new Date().toISOString(),
    });
    return true;
  }
  const { data, error } = await supabase
    .rpc("spend_gold_by_profile", { p_profile_id: profileId, p_amount: amount })
    .single();
  if (error) throw new Error(`Could not spend Gold: ${error.message}`);
  return Boolean((data as { success: boolean } | null)?.success);
}

export async function creditGoldByProfile(
  profileId: string,
  amount: number,
): Promise<PlayerProfile | null> {
  profileId = goldOwnerProfileId(profileId);
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Invalid Gold amount.");
  const supabase = adminClient();
  if (!supabase) {
    const entry = [...memoryProfiles.entries()].find(([, stored]) => stored.id === profileId);
    if (!entry) return null;
    const [token, current] = entry;
    if (current.unlimitedGold) return publicProfile(current);
    const next: StoredProfile = {
      ...current,
      goldBalance: current.goldBalance + amount,
      updatedAt: new Date().toISOString(),
    };
    memoryProfiles.set(token, next);
    return publicProfile(next);
  }

  const { data, error } = await supabase
    .rpc("credit_gold_by_profile", { p_profile_id: profileId, p_amount: amount })
    .single();
  if (error) throw new Error(`Could not credit Gold: ${error.message}`);
  const result = data as { success: boolean; gold_balance: number } | null;
  if (!result?.success) return null;

  const { data: row, error: readError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", profileId)
    .single();
  if (readError) throw new Error(`Could not load profile: ${readError.message}`);
  return publicProfile(fromRow(row));
}

export type LedgeredGoldResult = { success: true; goldBalance: number; alreadyApplied: boolean } | { success: false };

/**
 * Adds a ledger row and idempotency on `correlationId`: a retry returns the original result instead of debiting
 * twice.
 */
export async function spendGoldByProfileLedgered(
  profileId: string,
  amount: number,
  correlationId: string,
  reason: string,
): Promise<LedgeredGoldResult> {
  profileId = goldOwnerProfileId(profileId);
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Invalid Gold amount.");
  if (!correlationId) throw new Error("correlationId is required.");
  const supabase = adminClient();
  if (!supabase) {
    const key = `${correlationId}:debit`;
    const existing = memoryGoldLedger.get(key);
    const entry = [...memoryProfiles.entries()].find(([, stored]) => stored.id === profileId);
    if (!entry) return { success: false };
    if (existing) {
      return { success: true, goldBalance: entry[1].goldBalance, alreadyApplied: true };
    }
    const [token, current] = entry;
    if (!current.unlimitedGold && current.goldBalance < amount) return { success: false };
    const nextBalance = current.unlimitedGold ? current.goldBalance : current.goldBalance - amount;
    memoryProfiles.set(token, { ...current, goldBalance: nextBalance, updatedAt: new Date().toISOString() });
    if (!current.unlimitedGold) memoryGoldLedger.set(key, { profileId, amount: -amount, kind: "debit", reason, at: new Date().toISOString() });
    return { success: true, goldBalance: nextBalance, alreadyApplied: false };
  }

  const { data, error } = await supabase
    .rpc("spend_gold_by_profile_ledgered", {
      p_profile_id: profileId,
      p_amount: amount,
      p_correlation_id: correlationId,
      p_reason: reason,
    })
    .single();
  if (error) throw new Error(`Could not spend Gold: ${error.message}`);
  const result = data as { success: boolean; gold_balance: number; already_applied: boolean } | null;
  if (!result?.success) return { success: false };
  return { success: true, goldBalance: result.gold_balance, alreadyApplied: result.already_applied };
}

/**
 * Confirms the purchase in the same transaction as the debit. Use a stable correlation id and grant the purchase
 * idempotently.
 */
export async function spendConfirmedGoldByProfile(
  profileId: string,
  amount: number,
  correlationId: string,
  reason: string,
): Promise<boolean> {
  profileId = goldOwnerProfileId(profileId);
  const supabase = adminClient();
  if (!supabase) {
    const paid = await spendGoldByProfileLedgered(profileId, amount, correlationId, reason);
    if (paid.success) await confirmGoldDebitLedgered(correlationId);
    return paid.success;
  }
  const { data, error } = await supabase.rpc("spend_confirmed_gold_by_profile", {
    p_profile_id: profileId,
    p_amount: amount,
    p_correlation_id: correlationId,
    p_reason: reason,
  });
  if (error) throw new Error(`Could not complete the Gold payment: ${error.message}`);
  return data === true;
}

export async function spendStakeLedgered(
  profile: PlayerProfile,
  amount: number,
  correlationId: string,
  reason: string,
): Promise<PlayerProfile | null> {
  const debited = await spendGoldByProfileLedgered(profile.id, amount, correlationId, reason);
  return debited.success ? { ...profile, goldBalance: debited.goldBalance } : null;
}

/**
 * Every settlement and refund of one stake must use the debit's own `correlationId`: the first credit lands and
 * every later one is a no-op.
 */
export async function creditGoldByProfileLedgered(
  profileId: string,
  amount: number,
  correlationId: string,
  reason: string,
): Promise<LedgeredGoldResult> {
  profileId = goldOwnerProfileId(profileId);
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("Invalid Gold amount.");
  if (!correlationId) throw new Error("correlationId is required.");
  const supabase = adminClient();
  if (!supabase) {
    const key = `${correlationId}:credit`;
    const existing = memoryGoldLedger.get(key);
    const entry = [...memoryProfiles.entries()].find(([, stored]) => stored.id === profileId);
    if (!entry) return { success: false };
    if (existing) {
      return { success: true, goldBalance: entry[1].goldBalance, alreadyApplied: true };
    }
    const [token, current] = entry;
    const nextBalance = current.unlimitedGold ? current.goldBalance : current.goldBalance + amount;
    memoryProfiles.set(token, { ...current, goldBalance: nextBalance, updatedAt: new Date().toISOString() });
    if (!current.unlimitedGold) memoryGoldLedger.set(key, { profileId, amount, kind: "credit", reason, at: new Date().toISOString() });
    return { success: true, goldBalance: nextBalance, alreadyApplied: false };
  }

  const { data, error } = await supabase
    .rpc("credit_gold_by_profile_ledgered", {
      p_profile_id: profileId,
      p_amount: amount,
      p_correlation_id: correlationId,
      p_reason: reason,
    })
    .single();
  if (error) throw new Error(`Could not credit Gold: ${error.message}`);
  const result = data as { success: boolean; gold_balance: number; already_applied: boolean } | null;
  if (!result?.success) return { success: false };
  return { success: true, goldBalance: result.gold_balance, alreadyApplied: result.already_applied };
}

/**
 * What this player's Gold moved by since a moment, for one reason: credits positive, debits negative. The ledger
 * belongs to the player, so it outlives any farm of theirs.
 */
export async function goldMovesSince(profileId: string, reason: string, since: string): Promise<number[]> {
  profileId = goldOwnerProfileId(profileId);
  const supabase = adminClient();
  if (!supabase) {
    return [...memoryGoldLedger.values()]
      .filter((move) => move.profileId === profileId && move.reason === reason && move.at >= since)
      .map((move) => move.amount);
  }
  const { data, error } = await supabase
    .from("gold_ledger")
    .select("amount")
    .eq("profile_id", profileId)
    .eq("reason", reason)
    .neq("kind", "confirmed")
    .gte("created_at", since);
  if (error) throw new Error(`Could not read the Gold ledger: ${error.message}`);
  return (data as { amount: number }[]).map((move) => move.amount);
}

/** Call right after creating what the debit paid for, or reconcileOrphanedGoldDebits will refund it. */
export async function confirmGoldDebitLedgered(correlationId: string): Promise<void> {
  if (!correlationId) throw new Error("correlationId is required.");
  const supabase = adminClient();
  if (!supabase) return;
  const { error } = await supabase.rpc("confirm_gold_debit_ledgered", { p_correlation_id: correlationId });
  if (error) throw new Error(`Could not confirm Gold debit: ${error.message}`);
}

/**
 * Refunds through the debit's correlation id, so one that settles meanwhile is a no-op. Memory mode has no crash
 * boundary and so no orphans.
 */
export async function reconcileOrphanedGoldDebits(
  olderThanMinutes: number,
): Promise<{ found: number; refunded: number }> {
  const supabase = adminClient();
  if (!supabase) return { found: 0, refunded: 0 };

  const { data, error } = await supabase.rpc("find_orphaned_gold_debits", {
    p_older_than_minutes: olderThanMinutes,
  });
  if (error) throw new Error(`Could not scan for orphaned Gold debits: ${error.message}`);
  const orphans = (data ?? []) as {
    correlation_id: string;
    profile_id: string;
    amount: number;
    reason: string;
    created_at: string;
  }[];

  let refunded = 0;
  for (const orphan of orphans) {
    const result = await creditGoldByProfileLedgered(
      orphan.profile_id,
      orphan.amount,
      orphan.correlation_id,
      `reconciliation_refund:${orphan.reason}`,
    );
    if (result.success && !result.alreadyApplied) refunded += 1;
  }
  return { found: orphans.length, refunded };
}

/**
 * The ledger id to refund a stake against, among one player's debits whose ids start with `prefix`. Prefers one not
 * yet paid back, and a confirmed one over an unconfirmed one, since the reconcile sweep will not return those. When
 * all are paid back it still names one, so the refund is a no-op. Null when there is no such debit.
 */
export async function findStakeToRefund(profileId: string, prefix: string): Promise<string | null> {
  profileId = goldOwnerProfileId(profileId);
  const supabase = adminClient();
  let rows: { correlation_id: string; kind: string }[];
  if (!supabase) {
    rows = [...memoryGoldLedger.entries()]
      .filter(([key, row]) => row.profileId === profileId && key.startsWith(prefix))
      .map(([key, row]) => ({ correlation_id: key.slice(0, -(row.kind.length + 1)), kind: row.kind }));
  } else {
    const { data, error } = await supabase
      .from("gold_ledger")
      .select("correlation_id, kind")
      .eq("profile_id", profileId)
      .like("correlation_id", `${prefix}%`)
      .order("id", { ascending: true });
    if (error) throw new Error(`Could not look up that stake: ${error.message}`);
    rows = data ?? [];
  }

  const idsOf = (kind: string) => rows.filter((row) => row.kind === kind).map((row) => row.correlation_id);
  const debits = idsOf("debit");
  const credited = new Set(idsOf("credit"));
  const confirmed = new Set(idsOf("confirmed"));
  const owed = debits.filter((id) => !credited.has(id));
  return owed.find((id) => confirmed.has(id)) ?? owed[0] ?? debits[0] ?? null;
}

export async function completeOnboardingTour(token: string): Promise<void> {
  const supabase = adminClient();
  const now = new Date().toISOString();
  if (!supabase) {
    const current = memoryProfiles.get(token);
    if (!current) return;
    if (current.onboardingTourCompletedAt) return;
    memoryProfiles.set(token, { ...current, onboardingTourCompletedAt: now, updatedAt: now });
    return;
  }
  await supabase
    .from("profiles")
    .update({ onboarding_tour_completed_at: now, updated_at: now })
    .eq("session_token", token)
    .is("onboarding_tour_completed_at", null);
}

/** Flags (or unflags) a profile so spendGold never actually deducts from it, for gifting a specific person free play. */
export async function setUnlimitedGold(profileId: string, unlimited: boolean): Promise<void> {
  profileId = goldOwnerProfileId(profileId);
  return setProfileFlag(profileId, "unlimitedGold", unlimited, "unlimited_gold", "Gold flag");
}
