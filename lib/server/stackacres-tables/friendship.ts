import "server-only";

/**
 * Friendship with townspeople and the gifts given.
 */

import { farmMemory } from "../stackacres-memory";
import { freshFriendship, friendshipDayUsed, giftPreference, type NpcId, type StoredFriendship, type StoredGift } from "@/lib/stackacres/friendship";
import { adminClient } from "../supabase-admin";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import { memoryInventory } from "./inventory";

const memoryFriendship = farmMemory("Friendship", () => new Map<string, StoredFriendshipRow>());

/**
 * The day gate and the one-rung-per-gift rule are written in the `give_homestead_gift` RPC and in the memory
 * branch below. Keep them in step.
 */

export type StoredFriendshipRow = StoredFriendship;

const FRESH_FRIENDSHIP: StoredFriendshipRow = freshFriendship();

interface FriendshipDbRow {
  npc: string;
  points: number | string;
  last_gifted_day: string | null;
  last_greeted_day: string | null;
  claimed_rungs: number[] | null;
  // Missing until the migration that adds them has run.
  first_gift?: string | null;
  first_gift_day?: string | null;
  loved_gift?: string | null;
  loved_gift_day?: string | null;
  story_chapter?: number | null;
  story_day?: string | null;
}

const giftOf = (item?: string | null, day?: string | null): StoredGift | null => (item && day ? { item, day } : null);

export function stackAcresFriendshipFromBatchRows(rows: FriendshipDbRow[], npc: NpcId): StoredFriendshipRow {
  const row = rows.find((entry) => entry.npc === npc);
  if (!row) return FRESH_FRIENDSHIP;
  return {
    points: Number(row.points),
    lastGiftedDay: row.last_gifted_day,
    lastGreetedDay: row.last_greeted_day,
    claimedRungs: row.claimed_rungs ?? [],
    firstGift: giftOf(row.first_gift, row.first_gift_day),
    lovedGift: giftOf(row.loved_gift, row.loved_gift_day),
    storyChapter: row.story_chapter ?? null,
    storyDay: row.story_day ?? null,
  };
}

export async function readStackAcresFriendship(profileId: string, npc: NpcId): Promise<StoredFriendshipRow> {
  const supabase = adminClient();
  if (!supabase) return memoryFriendship.get(`${profileId}:${npc}`) ?? FRESH_FRIENDSHIP;

  const { data, error } = await supabase.from("homestead_friendship").select("*").eq("profile_id", profileId).eq("npc", npc).maybeSingle();
  if (error) throw new Error(`Could not read your standing with him: ${error.message}`);
  return stackAcresFriendshipFromBatchRows(data ? [data as FriendshipDbRow] : [], npc);
}

/**
 * Writes down that a chapter was heard. The guard is in the update itself, so a repeated or out-of-order request
 * changes nothing and says so.
 */
export async function hearStackAcresStory(profileId: string, npc: NpcId, chapter: number, needed: number, today: string): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${npc}`;
    const stored = memoryFriendship.get(key);
    if (!stored || stored.points < needed || stored.storyChapter !== chapter - 1 || friendshipDayUsed(stored.storyDay, today)) return false;
    memoryFriendship.set(key, { ...stored, storyChapter: chapter, storyDay: today });
    return true;
  }
  const { data, error } = await supabase
    .from("homestead_friendship")
    .update({ story_chapter: chapter, story_day: today, updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("npc", npc)
    .eq("story_chapter", chapter - 1)
    .gte("points", needed)
    .or(`story_day.is.null,story_day.lt.${today}`)
    .select("npc");
  if (error) throw new Error(`Could not write down that story: ${error.message}`);
  return (data ?? []).length > 0;
}

interface GiftAttemptResult {
  points: number;
  outcome: "gifted" | "already-gifted-today" | "insufficient-item";
  grantedRung: number | null;
}

/** The day gate is checked before the debit: a refused gift must never cost the item. */
export async function giveStackAcresGift(
  profileId: string,
  npc: NpcId,
  item: MachineItemId,
  points: number,
  today: string,
  rungThresholds: readonly number[],
): Promise<GiftAttemptResult> {
  const supabase = adminClient();
  if (!supabase) {
    const key = `${profileId}:${npc}`;
    const stored = memoryFriendship.get(key) ?? FRESH_FRIENDSHIP;
    if (friendshipDayUsed(stored.lastGiftedDay, today)) {
      return { points: stored.points, outcome: "already-gifted-today", grantedRung: null };
    }
    const invKey = `${profileId}:${item}`;
    const held = memoryInventory.get(invKey) ?? 0;
    if (held < 1) {
      return { points: stored.points, outcome: "insufficient-item", grantedRung: null };
    }
    memoryInventory.set(invKey, held - 1);
    const newPoints = stored.points + points;
    let grantedRung: number | null = null;
    for (let i = 0; i < rungThresholds.length; i++) {
      if (newPoints >= rungThresholds[i] && !stored.claimedRungs.includes(i)) {
        grantedRung = i;
        break;
      }
    }
    const claimedRungs = grantedRung === null ? stored.claimedRungs : [...stored.claimedRungs, grantedRung];
    const given = { item, day: today };
    memoryFriendship.set(key, {
      ...stored,
      points: newPoints,
      lastGiftedDay: today,
      claimedRungs,
      // Older saves could earn points just by saying hello.
      firstGift: stored.lastGiftedDay === null && stored.firstGift === null ? given : stored.firstGift,
      lovedGift: giftPreference(npc, item) === "loved" ? given : stored.lovedGift,
    });
    return { points: newPoints, outcome: "gifted", grantedRung };
  }

  const { data, error } = await supabase
    .rpc("give_homestead_gift", {
      p_profile_id: profileId,
      p_npc: npc,
      p_item: item,
      p_points: points,
      p_today: today,
      p_rung_thresholds: rungThresholds,
    })
    .maybeSingle();
  if (error) throw new Error(`Could not give him that: ${error.message}`);
  const row = data as { points: number | string; outcome: string; granted_rung: number | string | null };
  return {
    points: Number(row.points),
    outcome: row.outcome as GiftAttemptResult["outcome"],
    grantedRung: row.granted_rung === null ? null : Number(row.granted_rung),
  };
}
