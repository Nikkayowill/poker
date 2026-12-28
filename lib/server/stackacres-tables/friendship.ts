import "server-only";

/**
 * Friendship with townspeople and the gifts given.
 */

import { farmMemory } from "../stackacres-memory";
import type { NpcId } from "@/lib/stackacres/friendship";
import { adminClient } from "../supabase-admin";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import { memoryInventory } from "./inventory";

const memoryFriendship = farmMemory("Friendship", () => new Map<string, StoredFriendshipRow>());

/**
 * The day gate and the one-rung-per-gift rule are written in the `give_homestead_gift` RPC and in the memory
 * branch below. Keep them in step.
 */

export interface StoredFriendshipRow {
  points: number;
  lastGiftedDay: string | null;
  lastGreetedDay: string | null;
  claimedRungs: readonly number[];
}

const FRESH_FRIENDSHIP: StoredFriendshipRow = { points: 0, lastGiftedDay: null, lastGreetedDay: null, claimedRungs: [] };

export function stackAcresFriendshipFromBatchRows(
  rows: {
    npc: string;
    points: number | string;
    last_gifted_day: string | null;
    last_greeted_day: string | null;
    claimed_rungs: number[] | null;
  }[],
  npc: NpcId,
): StoredFriendshipRow {
  const row = rows.find((entry) => entry.npc === npc);
  if (!row) return FRESH_FRIENDSHIP;
  return {
    points: Number(row.points),
    lastGiftedDay: row.last_gifted_day,
    lastGreetedDay: row.last_greeted_day,
    claimedRungs: row.claimed_rungs ?? [],
  };
}

export async function readStackAcresFriendship(profileId: string, npc: NpcId): Promise<StoredFriendshipRow> {
  const supabase = adminClient();
  if (!supabase) return memoryFriendship.get(`${profileId}:${npc}`) ?? FRESH_FRIENDSHIP;

  const { data, error } = await supabase
    .from("homestead_friendship")
    .select("points, last_gifted_day, last_greeted_day, claimed_rungs")
    .eq("profile_id", profileId)
    .eq("npc", npc)
    .maybeSingle();
  if (error) throw new Error(`Could not read your standing with him: ${error.message}`);
  return stackAcresFriendshipFromBatchRows(
    data
      ? [
          {
            npc,
            points: (data as { points: number | string }).points,
            last_gifted_day: (data as { last_gifted_day: string | null }).last_gifted_day,
            last_greeted_day: (data as { last_greeted_day: string | null }).last_greeted_day,
            claimed_rungs: (data as { claimed_rungs: number[] | null }).claimed_rungs,
          },
        ]
      : [],
    npc,
  );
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
    if (stored.lastGiftedDay === today) {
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
    memoryFriendship.set(key, { ...stored, points: newPoints, lastGiftedDay: today, claimedRungs });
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
