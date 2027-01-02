import "server-only";
import { STACKACRES_CATALOGUE } from "@/lib/stackacres/catalogue";
import { baseYieldQuantity } from "@/lib/stackacres/items";
import { RAY_HEN, RAY_SUPPER } from "@/lib/stackacres/ray-hen";
import { adminClient } from "../supabase-admin";
import { memoryInventory } from "./inventory";
import { memoryStackAcresSecretLedger as flags } from "./ledgers";
import { createStackAcresUnit, memoryUnits } from "./units";

type Welcome = "given" | "ask" | "home" | "full" | "short";

export async function welcomeRaysHen(profileId: string, id: string, capacity: number, now: Date): Promise<Welcome> {
  const def = STACKACRES_CATALOGUE.hen;
  const readyAt = new Date(now.getTime() + def.durationMs);
  const yieldQuantity = baseYieldQuantity("hen");
  const supabase = adminClient();
  if (supabase) {
    const { data, error } = await supabase.rpc("welcome_rays_hen", {
      p_profile_id: profileId, p_unit_id: id, p_now: now.toISOString(), p_ready: readyAt.toISOString(),
      p_stake: def.seedCost, p_yield: yieldQuantity, p_capacity: capacity,
    });
    if (error || !["given", "ask", "home", "full", "short"].includes(data)) {
      throw new Error(`Could not welcome Ray's hen: ${error?.message ?? "no answer"}`);
    }
    return data;
  }

  const receipt = `${profileId}:${RAY_HEN}`;
  const grain = `${profileId}:wheat`;
  if (flags.get(receipt)) return "given";
  if (!flags.get(`${profileId}:${RAY_SUPPER}`)) return "ask";
  if ([...memoryUnits.values()].filter(unit => unit.profileId === profileId && unit.stock === "hen").length >= capacity) return "full";
  const wheat = memoryInventory.get(grain) ?? 0;
  if (wheat < 1) return "short";
  // No await between checking the receipt and reserving the one gift.
  flags.set(receipt, 1);
  memoryInventory.set(grain, wheat - 1);
  try {
    await createStackAcresUnit(profileId, {
      id, stock: "hen", stake: def.seedCost, yieldQuantity, startedAt: now, readyAt,
      lastFedAt: now, lastWateredAt: null, permanent: true,
    });
  } catch (error) {
    flags.delete(receipt);
    memoryInventory.set(grain, (memoryInventory.get(grain) ?? 0) + 1);
    throw error;
  }
  return "given";
}
