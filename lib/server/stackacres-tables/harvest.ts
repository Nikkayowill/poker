import "server-only";
import { isLivestock } from "@/lib/stackacres/catalogue";
import type { CropDays } from "@/lib/stackacres/crop-days";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import { adminClient } from "../supabase-admin";
import type { StoredStackAcresUnit } from "./units";

/** What settling one ready unit does to it, and what it puts on the shelf if the settlement lands. */
export interface HarvestUnitPlan {
  unit: StoredStackAcresUnit;
  /** Set for a unit that turns mucked. */
  muckFee: number | null;
  /** Set for owned stock, which starts its next cycle. Neither set: the row is removed. */
  restart: { readyAt: Date; wateredAt: Date | null; fedAt: string | null; crop?: CropDays | null } | null;
  credits: readonly { item: MachineItemId; quantity: number }[];
  /** The bed this crop leaves richer, if any. */
  enrichSlot: number | null;
}

/**
 * Settles every unit that is still as it was read and shelves what those yield, in one transaction
 * (`harvest_homestead_units`): a server that dies part way leaves the beds full or the crop shelved, never neither.
 * Tried again under the same `key`, it changes nothing and answers what the first try did.
 * Null when there is no such function to call: in memory, or on a database that does not have it yet. The caller
 * then settles and shelves in separate writes, as it always did. `plan` is only asked for when there is.
 */
export async function harvestStackAcresUnitsAtOnce(
  profileId: string,
  now: Date,
  plan: () => readonly HarvestUnitPlan[],
  key: string,
): Promise<{ settled: Set<string>; revision: number } | null> {
  const supabase = adminClient();
  if (!supabase) return null;
  const plans = plan();
  const { data, error } = await supabase.rpc("harvest_homestead_units", {
    p_profile_id: profileId,
    p_now: now.toISOString(),
    p_units: plans.map(({ unit, muckFee, restart, credits, enrichSlot }) => ({
      id: unit.id,
      version: unit.version,
      livestock: isLivestock(unit.stock),
      mode: restart ? "restart" : muckFee === null ? "remove" : "muck",
      ready_at: restart?.readyAt.toISOString() ?? null,
      last_watered_at: restart?.wateredAt?.toISOString() ?? null,
      fed_at: restart?.fedAt ?? null,
      crop: restart?.crop
        ? {
            grow_days: restart.crop.growDays,
            days_grown: restart.crop.daysGrown,
            settled_day: restart.crop.settledDay,
            watered_day: restart.crop.wateredDay,
          }
        : null,
      muck_fee: muckFee,
      credits: credits.map(({ item, quantity }) => ({ item, quantity })),
      enrich_slot: enrichSlot,
    })),
    p_key: key,
  });
  if (error) {
    // PGRST202: this database does not have the function yet.
    if (error.code === "PGRST202") return null;
    throw new Error(`Could not bring that harvest in: ${error.message}`);
  }
  const answer = data as { settled?: unknown; revision?: unknown } | null;
  if (!answer || !Array.isArray(answer.settled)) throw new Error("Could not bring that harvest in: no answer");
  return { settled: new Set(answer.settled.map(String)), revision: Number(answer.revision) };
}
