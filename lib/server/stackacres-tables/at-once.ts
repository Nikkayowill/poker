import "server-only";
import type { StackAcresEnergyAnchor } from "@/lib/stackacres/energy";
import type { ServingSource } from "@/lib/stackacres/feeding";
import type { LandObstacleState } from "@/lib/stackacres/land-clearing";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import { adminClient } from "../supabase-admin";
import type { StoredLandObstacle } from "./gathering";
import type { StoredStackAcresUnit } from "./units";

/**
 * Small farm actions saved in one transaction each: a swing at an obstacle, a landed fish, a meal. Tried again
 * under the same `key`, one that landed changes nothing and answers what it did the first time.
 *
 * Every one answers null when there is no such function to call: in memory, or on a database that does not have it
 * yet. The caller then makes the separate writes it always did.
 */
async function atOnce(name: string, args: Record<string, unknown>, what: string): Promise<Record<string, unknown> & { status: string } | null> {
  const supabase = adminClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    // PGRST202: this database does not have the function yet.
    if (error.code === "PGRST202") return null;
    throw new Error(`Could not ${what}: ${error.message}`);
  }
  if (typeof (data as { status?: unknown } | null)?.status !== "string") throw new Error(`Could not ${what}: no answer`);
  return data as Record<string, unknown> & { status: string };
}

type LandSwingOutcome =
  | { kind: "landed"; revision: number }
  /** Another tap changed it first. Nothing was written, energy included. */
  | { kind: "stale" }
  /** Nothing was written; read the energy again and retry. */
  | { kind: "energy-stale" };

/** The obstacle, what it gives, the energy and the Forestry XP (`swing_homestead_land`). */
export async function swingStackAcresLandAtOnce(
  current: StoredLandObstacle,
  next: LandObstacleState,
  goods: { item: MachineItemId | null; quantity: number },
  energy: { expectedVersion: number; next: StackAcresEnergyAnchor },
  xp: number,
  key: string,
): Promise<LandSwingOutcome | null> {
  const answer = await atOnce("swing_homestead_land", {
    p_profile_id: current.profileId,
    p_obstacle_id: current.obstacleId,
    p_version: current.version,
    p_next_hits: next.hitsRemaining,
    p_next_cleared_at: next.clearedAt,
    p_item: goods.item,
    p_quantity: goods.item ? goods.quantity : 0,
    p_energy_version: energy.expectedVersion,
    p_energy_level: energy.next.level,
    p_energy_updated_at: energy.next.updatedAt,
    p_xp: xp,
    p_key: key,
  }, "clear that");
  if (!answer) return null;
  if (answer.status === "landed") return { kind: "landed", revision: Number(answer.revision) };
  return { kind: answer.status === "energy-stale" ? "energy-stale" : "stale" };
}

/**
 * The bait, the fish and the Fishing XP (`land_homestead_fish`). `caught` is kept with the key and answered again,
 * because the XP this gives changes which fish the same cast would work out to.
 */
export async function landStackAcresFishAtOnce<Caught extends { species: string }>(
  profileId: string,
  caught: Caught,
  bait: MachineItemId | null,
  xp: number,
  key: string,
): Promise<{ caught: Caught; revision: number } | "no-bait" | null> {
  const answer = await atOnce("land_homestead_fish", {
    p_profile_id: profileId,
    p_species: caught.species,
    p_bait: bait,
    p_catch: caught,
    p_xp: xp,
    p_key: key,
  }, "land that fish");
  if (!answer) return null;
  if (answer.status === "no-bait") return "no-bait";
  return { caught: answer.catch as Caught, revision: Number(answer.revision) };
}

/** One way to feed an animal: what it eats, the straw that goes with it, and what the animal's row then says. */
export interface MealPlan {
  servings: readonly ServingSource[];
  straw: number;
  fedAt: Date;
  /** The row's whole feed bonus afterwards. */
  feedBonus: number;
}

/**
 * The straw, the servings and the animal (`feed_homestead_unit`). The first of `meals` the stores can cover whole
 * is eaten, and its place in the list answered.
 */
export async function feedStackAcresUnitAtOnce(
  unit: StoredStackAcresUnit,
  clock: { readyAt: Date; startedAt: Date | null },
  meals: readonly MealPlan[],
  key: string,
): Promise<{ meal: number } | "no-bedding" | "no-feed" | "moved-on" | null> {
  const answer = await atOnce("feed_homestead_unit", {
    p_profile_id: unit.profileId,
    p_unit_id: unit.id,
    p_version: unit.version,
    p_ready_at: clock.readyAt.toISOString(),
    p_started_at: clock.startedAt?.toISOString() ?? null,
    p_meals: meals.map(({ servings, straw, fedAt, feedBonus }) => ({
      fed_at: fedAt.toISOString(),
      feed_bonus: feedBonus,
      straw,
      take: [...new Set(servings)].map((source) => ({ source, quantity: servings.filter((serving) => serving === source).length })),
    })),
    p_key: key,
  }, "feed that");
  if (!answer) return null;
  if (answer.status === "fed") return { meal: Number(answer.meal) };
  return answer.status === "no-bedding" || answer.status === "no-feed" ? answer.status : "moved-on";
}
