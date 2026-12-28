import "server-only";
import { randomUUID } from "crypto";
import {
  cosmetics,
  cosmeticById,
  isFreeCosmetic,
  isPurchasable,
  normalizeEquipped,
  CHIP_DESIGN_DENOMINATIONS,
  type ChipDesignDenomination,
  type EquippedCosmetics,
} from "@/lib/cosmetics/catalog";
import type { PlayerProfile } from "@/lib/profile/types";
import { ensureProfile, setEquippedInMemory, spendConfirmedGoldByProfile } from "./profile-store";
import { adminClient } from "./supabase-admin";

declare global {
  var __riverRoomCosmetics: Map<string, Set<string>> | undefined;
}

const memoryOwned = globalThis.__riverRoomCosmetics ?? new Map<string, Set<string>>();
globalThis.__riverRoomCosmetics = memoryOwned;

/** Free items are owned implicitly and never written to the ownership table. */
export async function listOwnedCosmetics(
  profileId: string,
  options?: { adminBadge?: boolean },
): Promise<string[]> {
  const free = cosmetics.filter(isFreeCosmetic).map((item) => item.id);
  const admin = options?.adminBadge ? cosmetics.filter((item) => item.adminOnly).map((item) => item.id) : [];

  const supabase = adminClient();
  if (!supabase) {
    return [...new Set([...free, ...admin, ...(memoryOwned.get(profileId) ?? [])])];
  }

  const { data, error } = await supabase
    .from("player_cosmetics")
    .select("cosmetic_id")
    .eq("profile_id", profileId);
  if (error) throw new Error(`Could not load your collection: ${error.message}`);
  return [...new Set([...free, ...admin, ...(data ?? []).map((row) => String(row.cosmetic_id))])];
}

interface PurchaseResult {
  profile: PlayerProfile;
  owned: string[];
}

/** Price and eligibility come from the server's catalog, never the request. */
export async function purchaseCosmetic(
  token: string,
  profile: PlayerProfile,
  cosmeticId: string,
): Promise<PurchaseResult> {
  const item = cosmeticById(cosmeticId);
  if (!item) throw new Error("That item doesn't exist.");
  if (isFreeCosmetic(item)) throw new Error("That item is already yours.");
  if (!isPurchasable(item)) {
    throw new Error("That item can only be earned, not bought.");
  }
  return buyOwnedItem(token, profile, cosmeticId, item.price as number);
}

/**
 * Balance check, debit and ownership insert share one locked transaction, so a double tap pays once. The price
 * must be the server's.
 */
export async function buyOwnedItem(
  token: string,
  profile: PlayerProfile,
  cosmeticId: string,
  price: number,
): Promise<PurchaseResult> {
  const supabase = adminClient();
  if (!supabase) {
    const owned = memoryOwned.get(profile.id) ?? new Set<string>();
    if (owned.has(cosmeticId)) throw new Error("You already own that item.");
    if (!(await spendConfirmedGoldByProfile(profile.id, price, `cosmetic:${randomUUID()}`, "cosmetic_purchase"))) {
      throw new Error("Not enough Gold.");
    }
    owned.add(cosmeticId);
    memoryOwned.set(profile.id, owned);
    return { profile: await ensureProfile(token), owned: await listOwnedCosmetics(profile.id) };
  }

  const { data, error } = await supabase
    .rpc("purchase_cosmetic", { p_token: token, p_cosmetic_id: cosmeticId, p_price: price })
    .single();
  if (error) throw new Error(`Could not complete that purchase: ${error.message}`);
  const result = data as { ok: boolean; reason: string; new_balance: number } | null;
  if (!result?.ok) {
    if (result?.reason === "already_owned") throw new Error("You already own that item.");
    if (result?.reason === "insufficient") throw new Error("Not enough Gold.");
    throw new Error("Could not complete that purchase.");
  }

  return { profile: await ensureProfile(token), owned: await listOwnedCosmetics(profile.id) };
}

/** Ownership is re-checked here; the client's list proves nothing. */
export async function equipCosmetic(
  token: string,
  profile: PlayerProfile,
  cosmeticId: string,
): Promise<EquippedCosmetics> {
  const item = cosmeticById(cosmeticId);
  if (!item) throw new Error("That item doesn't exist.");
  // A chip design fills one of four denomination slots (assignChipDesign), so it cannot be equipped here.
  if (item.slot === "chipDesign") {
    throw new Error("Chip designs are assigned per denomination, not equipped directly.");
  }

  const owned = await listOwnedCosmetics(profile.id, { adminBadge: profile.adminBadge });
  if (!owned.includes(cosmeticId)) throw new Error("You don't own that item yet.");

  const equipmentKey = item.slot === "avatar" ? "avatar2d" : item.slot;
  const next = normalizeEquipped({ ...profile.equipped, [equipmentKey]: cosmeticId });
  const now = new Date().toISOString();

  const supabase = adminClient();
  if (!supabase) {
    setEquippedInMemory(token, next, now);
    return next;
  }

  const { error } = await supabase
    .from("profiles")
    .update({ equipped: next, updated_at: now })
    .eq("session_token", token);
  if (error) throw new Error(`Could not equip that item: ${error.message}`);
  return next;
}

export async function assignChipDesign(
  token: string,
  profile: PlayerProfile,
  denomination: ChipDesignDenomination,
  cosmeticId: string | null,
): Promise<EquippedCosmetics> {
  if (!CHIP_DESIGN_DENOMINATIONS.includes(denomination)) {
    throw new Error("That isn't a chip denomination.");
  }
  if (cosmeticId !== null) {
    const item = cosmeticById(cosmeticId);
    if (!item) throw new Error("That item doesn't exist.");
    if (item.slot !== "chipDesign") throw new Error("That item isn't a chip design.");
    const owned = await listOwnedCosmetics(profile.id);
    if (!owned.includes(cosmeticId)) throw new Error("You don't own that item yet.");
  }

  const nextChipDesigns = { ...profile.equipped.chipDesigns };
  if (cosmeticId === null) delete nextChipDesigns[denomination];
  else nextChipDesigns[denomination] = cosmeticId;
  const next = normalizeEquipped({ ...profile.equipped, chipDesigns: nextChipDesigns });
  const now = new Date().toISOString();

  const supabase = adminClient();
  if (!supabase) {
    setEquippedInMemory(token, next, now);
    return next;
  }

  const { error } = await supabase
    .from("profiles")
    .update({ equipped: next, updated_at: now })
    .eq("session_token", token);
  if (error) throw new Error(`Could not assign that chip design: ${error.message}`);
  return next;
}

export async function awardCosmetic(profileId: string, cosmeticId: string): Promise<void> {
  const item = cosmeticById(cosmeticId);
  if (!item) throw new Error("That item doesn't exist.");

  const supabase = adminClient();
  if (!supabase) {
    const owned = memoryOwned.get(profileId) ?? new Set<string>();
    owned.add(cosmeticId);
    memoryOwned.set(profileId, owned);
    return;
  }
  const { error } = await supabase
    .from("player_cosmetics")
    .upsert(
      { profile_id: profileId, cosmetic_id: cosmeticId, source: "award" },
      { onConflict: "profile_id,cosmetic_id", ignoreDuplicates: true },
    );
  if (error) throw new Error(`Could not award that item: ${error.message}`);
}
