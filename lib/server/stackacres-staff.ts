import "server-only";
import type { Venue } from "@/lib/stackacres/restaurant-menu";

export const kitchenKey = (id: string, venue: Venue) => venue === "bakery" ? `${id}:bakery` : id;

/** Memory equivalent of stackacres_check_staff. Check and write synchronously so two tabs cannot both hire. */
export function staffConflict(id: string, here: Venue | "grocery", current: string[], next: string[]): boolean {
  const hired = next.filter((name) => !current.includes(name));
  if (!hired.length) return false;
  if (here !== "grocery" && globalThis.__riverRoomStackAcresGrocery?.get(id)?.staff.some((name) => hired.includes(name))) return true;
  return (["restaurant", "bakery"] as const).some((venue) => venue !== here &&
    globalThis.__riverRoomStackAcresRestaurant?.get(kitchenKey(id, venue))?.staff.some(({ name }) => hired.includes(name)));
}
