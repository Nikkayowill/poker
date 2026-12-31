import "server-only";
import type { CropSales } from "@/lib/stackacres/crop-pay";
import { farmsOfSameOwner, goldOwnerProfileId } from "./profile-store";
import { ownedHomeCount } from "./stackacres-housing-store";
import { heldMemory } from "./stackacres-memory";
import { adminClient } from "./supabase-admin";

/** What a player has used of the limits that count all of their farms together. */
export interface PlayerLimits {
  readonly cropSales: CropSales;
  readonly homesElsewhere: number;
}

const cropDays = heldMemory("CropSaleDays", () => new Map<string, number>());
const cropKey = (farmProfileId: string, day: string) => `${goldOwnerProfileId(farmProfileId)}:${day}`;

/** Memory mode only: the database counts inside the sale. */
export function cropGoldInMemory(farmProfileId: string, day: string): number {
  return cropDays.get(cropKey(farmProfileId, day)) ?? 0;
}

export function addCropGoldInMemory(farmProfileId: string, day: string, gold: number): void {
  cropDays.set(cropKey(farmProfileId, day), cropGoldInMemory(farmProfileId, day) + gold);
}

export async function readPlayerLimits(farmProfileId: string, day: string): Promise<PlayerLimits> {
  const db = adminClient();
  if (!db) {
    const others = farmsOfSameOwner(farmProfileId).filter((id) => id !== farmProfileId);
    return { cropSales: { day, gold: cropGoldInMemory(farmProfileId, day) }, homesElsewhere: others.reduce((sum, id) => sum + ownedHomeCount(id), 0) };
  }
  const { data, error } = await db.rpc("read_stackacres_player_limits", { p_farm: farmProfileId, p_day: day });
  if (error || !data) throw new Error(`Could not read this player's limits: ${error?.message ?? "no answer"}`);
  const row = data as { crop_gold: number; homes_elsewhere: number };
  return { cropSales: { day, gold: row.crop_gold }, homesElsewhere: row.homes_elsewhere };
}

/** For showing only. A failed read shows nothing used, and the sale or purchase still checks for itself. */
export async function playerLimitsOrNone(farmProfileId: string, day: string): Promise<PlayerLimits> {
  try {
    return await readPlayerLimits(farmProfileId, day);
  } catch (error) {
    console.error("stackacres.player_limits_unread", { profileId: farmProfileId, error });
    return { cropSales: { day, gold: 0 }, homesElsewhere: 0 };
  }
}
