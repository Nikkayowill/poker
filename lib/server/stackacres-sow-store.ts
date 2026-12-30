import "server-only";
import { isStackAcresCrop } from "@/lib/stackacres/catalogue";
import { adminClient } from "./supabase-admin";
import { bumpStackAcresRevision } from "./stackacres-revision-store";
import { adjustStackAcresSeedStock, readStackAcresSeedStock } from "./stackacres-seed-store";
import { setStackAcresSoilTileEnriched } from "./stackacres-soil-store";
import { GreenhouseFullError, SoilSlotConflictError, createStackAcresUnit } from "./stackacres-store";

export type SowEntry = Parameters<typeof createStackAcresUnit>[1];

type SowOutcome =
  | { kind: "sown"; unitId: string; revision: number }
  | { kind: "no-seed" }
  | { kind: "slot-taken" }
  | { kind: "greenhouse-full" };

/**
 * Takes the seed, creates the unit, spends the bed's enrichment and bumps the revision in one transaction
 * (`sow_homestead_crop`), so a refusal changes nothing. `enrichedSlot` is null when no enrichment was used.
 */
export async function sowStackAcresCrop(
  profileId: string,
  entry: SowEntry,
  enrichedSlot: number | null,
): Promise<SowOutcome> {
  if (!isStackAcresCrop(entry.stock)) throw new Error("Only crops are sown with seed.");
  const crop = entry.stock;
  const supabase = adminClient();

  if (!supabase) {
    // The same refusals in the same order as the database function.
    if (((await readStackAcresSeedStock(profileId))[crop] ?? 0) < 1) return { kind: "no-seed" };
    let unitId: string;
    try {
      unitId = (await createStackAcresUnit(profileId, entry)).id;
    } catch (error) {
      if (error instanceof SoilSlotConflictError) return { kind: "slot-taken" };
      if (error instanceof GreenhouseFullError) return { kind: "greenhouse-full" };
      throw error;
    }
    await adjustStackAcresSeedStock(profileId, crop, -1);
    if (enrichedSlot !== null) await setStackAcresSoilTileEnriched(profileId, enrichedSlot, false);
    return { kind: "sown", unitId, revision: await bumpStackAcresRevision(profileId) };
  }

  const { data, error } = await supabase
    .rpc("sow_homestead_crop", {
      p_profile_id: profileId,
      p_stock: crop,
      p_unit: {
        stake: entry.stake,
        yield_quantity: entry.yieldQuantity,
        started_at: entry.startedAt.toISOString(),
        ready_at: entry.readyAt.toISOString(),
        last_fed_at: entry.lastFedAt ? entry.lastFedAt.toISOString() : null,
        last_watered_at: entry.lastWateredAt ? entry.lastWateredAt.toISOString() : null,
        grow_days: entry.crop?.growDays ?? null,
        days_grown: entry.crop?.daysGrown ?? null,
        settled_day: entry.crop?.settledDay ?? null,
        watered_day: entry.crop?.wateredDay ?? null,
        housed_in: entry.housedIn ?? null,
        soil_slot: entry.soilSlot ?? null,
      },
      p_spend_enrichment_slot: enrichedSlot,
    })
    .single();
  if (error) {
    // ST004: no seed on hand. 23505: another sow took this bed first. 23514 from the Greenhouse gate: its last
    // bed went first. Anything else is a real error. Nothing was written in any of them.
    if (error.code === "ST004") return { kind: "no-seed" };
    if (error.code === "23514" && /Greenhouse full/.test(error.message)) return { kind: "greenhouse-full" };
    if (error.code === "23505" && (entry.soilSlot ?? null) !== null) return { kind: "slot-taken" };
    throw new Error(`Could not sow that: ${error.message}`);
  }
  const row = data as { unit_id: string; revision: number | string };
  return { kind: "sown", unitId: row.unit_id, revision: Number(row.revision) };
}
