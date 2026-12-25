import "server-only";

import type { RestaurantState } from "@/lib/stackacres/restaurant";
import { isRestaurantItemKind } from "@/lib/stackacres/restaurant-layout";
import { adminClient } from "./supabase-admin";

/**
 * Persistence for the restaurant a player owns (lib/stackacres/restaurant.ts), in `homestead_restaurant`
 * (20261224224744_stackacres_restaurant.sql).
 *
 * Every write names the version it read and lands only if the row is still at it, bumping it by one. A write
 * that finds the row moved on changes nothing and the service reads again. Paying for anything is the
 * service's job.
 */

declare global {
  var __riverRoomStackAcresRestaurant: Map<string, RestaurantState> | undefined;
}

const memoryRestaurant = globalThis.__riverRoomStackAcresRestaurant ?? new Map<string, RestaurantState>();
globalThis.__riverRoomStackAcresRestaurant = memoryRestaurant;

export function __resetStackAcresRestaurantForTest(): void {
  memoryRestaurant.clear();
}

interface RestaurantRow {
  seed: number | string;
  layout: RestaurantState["layout"];
  staff: RestaurantState["staff"];
  menu: RestaurantState["menu"];
  fridge: RestaurantState["fridge"];
  shift: RestaurantState["shift"];
  till_takings: number | string;
  till_wages: number | string;
  till_opened_at: number | string;
  collected: number | string;
  version: number | string;
}

const COLUMNS = "seed, layout, staff, menu, fridge, shift, till_takings, till_wages, till_opened_at, collected, version";

function stateOf(row: RestaurantRow): RestaurantState {
  return {
    seed: Number(row.seed),
    // A piece whose kind has since been retired is left out rather than breaking the room.
    layout: row.layout.filter((item) => isRestaurantItemKind(item.kind)),
    staff: row.staff,
    menu: row.menu,
    fridge: row.fridge,
    shift: row.shift,
    till: { takings: Number(row.till_takings), wages: Number(row.till_wages), openedAt: Number(row.till_opened_at) },
    collected: Number(row.collected),
    version: Number(row.version),
  };
}

/** The restaurant as its table holds it. */
export function restaurantRow(state: Omit<RestaurantState, "version">, version: number) {
  return {
    seed: state.seed,
    layout: state.layout,
    staff: state.staff,
    menu: state.menu,
    fridge: state.fridge,
    shift: state.shift,
    till_takings: state.till.takings,
    till_wages: state.till.wages,
    till_opened_at: state.till.openedAt,
    collected: state.collected,
    version,
  };
}

export async function readRestaurant(profileId: string): Promise<RestaurantState | null> {
  const supabase = adminClient();
  if (!supabase) {
    const state = memoryRestaurant.get(profileId);
    return state ? structuredClone(state) : null;
  }
  const { data, error } = await supabase.from("homestead_restaurant").select(COLUMNS).eq("profile_id", profileId).maybeSingle();
  if (error) throw new Error(`Could not read your restaurant: ${error.message}`);
  return data ? stateOf(data as RestaurantRow) : null;
}

/** Makes the restaurant theirs. False when this player already owns it. */
export async function createRestaurant(profileId: string, state: Omit<RestaurantState, "version">): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if (memoryRestaurant.has(profileId)) return false;
    memoryRestaurant.set(profileId, structuredClone({ ...state, version: 0 }));
    return true;
  }
  const { data, error } = await supabase
    .from("homestead_restaurant")
    .upsert({ profile_id: profileId, ...restaurantRow(state, 0) }, { onConflict: "profile_id", ignoreDuplicates: true })
    .select("profile_id");
  if (error) throw new Error(`Could not buy the restaurant: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Writes the restaurant as `next` if it is still at `expected`, moving it on by one. True when this call wrote it. */
export async function writeRestaurant(profileId: string, expected: number, next: Omit<RestaurantState, "version">): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryRestaurant.get(profileId);
    if (!current || current.version !== expected) return false;
    memoryRestaurant.set(profileId, structuredClone({ ...next, version: expected + 1 }));
    return true;
  }
  const { data, error } = await supabase
    .from("homestead_restaurant")
    .update({ ...restaurantRow(next, expected + 1), updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("version", expected)
    .select("profile_id");
  if (error) throw new Error(`Could not save your restaurant: ${error.message}`);
  return (data ?? []).length > 0;
}
