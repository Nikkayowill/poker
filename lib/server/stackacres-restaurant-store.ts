import "server-only";
import { kitchenKey, staffConflict } from "./stackacres-staff";

import type { Venue } from "@/lib/stackacres/restaurant-menu";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import { STARTING_BAKERY_LAYOUT, isPlacedPiece, isRestaurantItemKind, restaurantLayoutProblem, restaurantPlan, roomFor, type RestaurantPlacement } from "@/lib/stackacres/restaurant-layout";
import { adminClient } from "./supabase-admin";

/** Every write lands only if the row is still at the version it was read at. Paying is the service's job. */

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

const venueTable = (venue: Venue) => venue === "bakery" ? "homestead_bakery" : "homestead_restaurant";

/** Old bakeries used the restaurant grid. Refit on read, saving through the next normal versioned write. */
function fitBakery(state: RestaurantState): RestaurantState {
  if (state.shift.venue !== "bakery" || !restaurantLayoutProblem(state.layout, [], "bakery")) return state;
  const positions = new Map(STARTING_BAKERY_LAYOUT.map((item) => [item.id, item]));
  const layout: RestaurantPlacement[] = state.layout.map((item) => {
    const spot = positions.get(item.id);
    return spot && isPlacedPiece(item) ? { ...item, tx: spot.tx, ty: spot.ty } : { ...item, tx: null, ty: null };
  });
  // Preserve custom placements where they still fit. Everything else stays owned in the furniture tray.
  const { width, height } = roomFor("bakery");
  for (const [i, item] of state.layout.entries()) {
    if (!isPlacedPiece(item) || positions.has(item.id) || item.tx >= width - 1 || item.ty >= height - 1) continue;
    const stored = layout[i];
    layout[i] = item;
    if (restaurantLayoutProblem(layout, [], "bakery")) layout[i] = stored;
  }
  const { seats } = restaurantPlan(layout, "bakery");
  const taken = new Set<string>();
  const move = (id: string) => {
    const seat = seats.find((spot) => spot.id === id && !taken.has(id)) ?? seats.find((spot) => !taken.has(spot.id));
    // A very large old shift can have more live orders than the smaller room has places.
    // Keep those handoffs playable at the counter until the old tickets finish.
    if (!seat) return seats[0].id;
    taken.add(seat.id);
    return seat.id;
  };
  const tickets = state.shift.tickets.map((ticket) => ({ ...ticket, seat: move(ticket.seat) }));
  const waiting = state.shift.waiting.map((guest) => guest.seat ? { ...guest, seat: move(guest.seat) } : guest);
  return { ...state, layout, shift: { ...state.shift, tickets, waiting } };
}

export async function readRestaurant(profileId: string, venue: Venue = "restaurant"): Promise<RestaurantState | null> {
  const supabase = adminClient();
  if (!supabase) {
    const state = memoryRestaurant.get(kitchenKey(profileId, venue));
    return state ? fitBakery(structuredClone(state)) : null;
  }
  const { data, error } = await supabase.from(venueTable(venue)).select(COLUMNS).eq("profile_id", profileId).maybeSingle();
  if (error) throw new Error(`Could not read your restaurant: ${error.message}`);
  return data ? fitBakery(stateOf(data as RestaurantRow)) : null;
}

export async function createRestaurant(profileId: string, state: Omit<RestaurantState, "version">): Promise<boolean> {
  const venue = state.shift.venue ?? "restaurant";
  const supabase = adminClient();
  if (!supabase) {
    if (memoryRestaurant.has(kitchenKey(profileId, venue))) return false;
    if (staffConflict(profileId, venue, [], state.staff.map(({ name }) => name))) return false;
    memoryRestaurant.set(kitchenKey(profileId, venue), structuredClone({ ...state, version: 0 }));
    return true;
  }
  const { data, error } = await supabase
    .from(venueTable(venue))
    .upsert({ profile_id: profileId, ...restaurantRow(state, 0) }, { onConflict: "profile_id", ignoreDuplicates: true })
    .select("profile_id");
  if (error?.code === "23505") return false;
  if (error) throw new Error(`Could not buy the restaurant: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function writeRestaurant(profileId: string, expected: number, next: Omit<RestaurantState, "version">): Promise<boolean> {
  const venue = next.shift.venue ?? "restaurant";
  const supabase = adminClient();
  if (!supabase) {
    const current = memoryRestaurant.get(kitchenKey(profileId, venue));
    if (!current || current.version !== expected) return false;
    if (staffConflict(profileId, venue, current.staff.map(({ name }) => name), next.staff.map(({ name }) => name))) return false;
    memoryRestaurant.set(kitchenKey(profileId, venue), structuredClone({ ...next, version: expected + 1 }));
    return true;
  }
  const { data, error } = await supabase
    .from(venueTable(venue))
    .update({ ...restaurantRow(next, expected + 1), updated_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("version", expected)
    .select("profile_id");
  if (error?.code === "23505") return false;
  if (error) throw new Error(`Could not save your restaurant: ${error.message}`);
  return (data ?? []).length > 0;
}
