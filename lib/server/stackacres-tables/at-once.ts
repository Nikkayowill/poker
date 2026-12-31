import "server-only";
import type { CropDays } from "@/lib/stackacres/crop-days";
import type { StackAcresEnergyAnchor } from "@/lib/stackacres/energy";
import type { ServingSource } from "@/lib/stackacres/feeding";
import type { ForageNodeState } from "@/lib/stackacres/forage";
import type { LandObstacleState } from "@/lib/stackacres/land-clearing";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import type { RecipeId } from "@/lib/stackacres/recipes";
import { adminClient } from "../supabase-admin";
import type { StoredForageNode, StoredLandObstacle } from "./gathering";
import type { StoredMachine } from "./machines";
import type { StoredStackAcresUnit } from "./units";

/**
 * Farm actions saved in one transaction each: what an action costs, together with what it gives. Tried again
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

interface GoodsLine {
  readonly item: MachineItemId;
  readonly quantity: number;
}

/** The ingredients and the machine (`start_homestead_machine`). "lost" when another call started it first. */
export async function startStackAcresMachineAtOnce(
  machine: StoredMachine,
  run: { startedAt: Date; readyAt: Date; recipeId: RecipeId; units: number },
  inputs: readonly GoodsLine[],
  key: string,
): Promise<"started" | "short" | "lost" | null> {
  const answer = await atOnce("start_homestead_machine", {
    p_profile_id: machine.profileId,
    p_machine_id: machine.id,
    p_version: machine.version,
    p_started_at: run.startedAt.toISOString(),
    p_ready_at: run.readyAt.toISOString(),
    p_recipe_id: run.recipeId,
    p_units: run.units,
    p_inputs: inputs,
    p_key: key,
  }, "start that machine");
  if (!answer) return null;
  return answer.status === "started" || answer.status === "short" ? answer.status : "lost";
}

/** The bush and the energy (`pick_homestead_forage`). */
export async function pickStackAcresForageAtOnce(
  current: StoredForageNode,
  next: ForageNodeState,
  energy: { expectedVersion: number; next: StackAcresEnergyAnchor },
  key: string,
): Promise<LandSwingOutcome | null> {
  const answer = await atOnce("pick_homestead_forage", {
    p_profile_id: current.profileId,
    p_node_id: current.nodeId,
    p_version: current.version,
    p_picks: next.picks,
    p_picked_at: next.pickedAt,
    p_energy_version: energy.expectedVersion,
    p_energy_level: energy.next.level,
    p_energy_updated_at: energy.next.updatedAt,
    p_key: key,
  }, "pick that bush");
  if (!answer) return null;
  if (answer.status === "landed") return { kind: "landed", revision: Number(answer.revision) };
  return { kind: answer.status === "energy-stale" ? "energy-stale" : "stale" };
}

/**
 * The can, the beds and the Farming XP (`water_homestead_units`). Beds are watered in order until the can is empty,
 * and one that changed since it was read is passed over.
 */
export async function waterStackAcresUnitsAtOnce(
  profileId: string,
  now: Date,
  capacity: number,
  beds: readonly { unit: StoredStackAcresUnit; crop: CropDays; careBonus: number }[],
  xpEach: number,
  key: string,
): Promise<{ watered: Set<string>; revision: number | null } | "empty" | null> {
  const answer = await atOnce("water_homestead_units", {
    p_profile_id: profileId,
    p_capacity: capacity,
    p_now: now.toISOString(),
    p_units: beds.map(({ unit, crop, careBonus }) => ({
      id: unit.id,
      version: unit.version,
      grow_days: crop.growDays,
      days_grown: crop.daysGrown,
      settled_day: crop.settledDay,
      watered_day: crop.wateredDay,
      care_bonus: careBonus,
    })),
    p_xp: xpEach,
    p_key: key,
  }, "water that");
  if (!answer) return null;
  if (answer.status === "empty") return "empty";
  if (answer.status !== "watered") return { watered: new Set(), revision: null };
  return { watered: new Set((answer.watered as unknown[]).map(String)), revision: Number(answer.revision) };
}

export type StockedVenue = "lounge" | "grocery" | "restaurant" | "bakery";

/** Goods from the pack and the shop's row with them on its shelf (`stock_homestead_venue`). */
export async function stockStackAcresVenueAtOnce(
  profileId: string,
  venue: StockedVenue,
  version: number,
  row: Readonly<Record<string, unknown>>,
  goods: readonly GoodsLine[],
  key: string,
): Promise<"stocked" | "short" | "moved" | null> {
  const answer = await atOnce("stock_homestead_venue", {
    p_profile_id: profileId,
    p_venue: venue,
    p_version: version,
    p_row: row,
    p_goods: goods,
    p_key: key,
  }, "stock that shop");
  if (!answer) return null;
  return answer.status === "stocked" || answer.status === "short" ? answer.status : "moved";
}

/**
 * The trail closing, the tag, what was brought home and the Hunting XP (`settle_homestead_hunt`). With `tag` asked
 * for and none to take, the trail closes and nothing is brought home.
 */
export async function settleStackAcresHuntAtOnce(
  profileId: string,
  version: number,
  quietUntilMs: number,
  shot: { tag: boolean; goods: readonly GoodsLine[]; xp: number },
  key: string,
): Promise<{ tag: boolean; revision: number } | "moved" | null> {
  const answer = await atOnce("settle_homestead_hunt", {
    p_profile_id: profileId,
    p_version: version,
    p_quiet_until: quietUntilMs > 0 ? new Date(quietUntilMs).toISOString() : null,
    p_tag: shot.tag,
    p_goods: shot.goods,
    p_xp: shot.xp,
    p_key: key,
  }, "settle that shot");
  if (!answer) return null;
  return answer.status === "settled" ? { tag: answer.tag === true, revision: Number(answer.revision) } : "moved";
}

/** Sets a purchase's materials aside while it is made (`hold_homestead_goods`). */
export async function holdStackAcresGoods(profileId: string, goods: readonly GoodsLine[], key: string): Promise<"held" | { short: MachineItemId } | null> {
  const answer = await atOnce("hold_homestead_goods", { p_profile_id: profileId, p_goods: goods, p_key: key }, "set those materials aside");
  if (!answer) return null;
  return answer.status === "held" ? "held" : { short: answer.item as MachineItemId };
}

/** Uses up materials set aside, or puts them back. Whichever is asked first stands; asking again changes nothing. */
export async function settleStackAcresHeldGoods(profileId: string, key: string, spent: boolean): Promise<void> {
  await atOnce("settle_homestead_held_goods", { p_profile_id: profileId, p_key: key, p_spent: spent }, "settle those materials");
}

/** Puts back what purchases cut off over 15 minutes ago left aside, for one farm or (the nightly job) all of them. */
export async function returnStrandedStackAcresGoods(profileId?: string): Promise<{ returned: number }> {
  const supabase = adminClient();
  if (!supabase) return { returned: 0 };
  const { data, error } = await supabase.rpc("return_stranded_homestead_goods", { p_profile_id: profileId ?? null });
  if (error) {
    if (error.code === "PGRST202") return { returned: 0 };
    throw new Error(`Could not put stranded materials back: ${error.message}`);
  }
  return { returned: Number(data) };
}
