import { hashString, mulberry32 } from "@/lib/seeded-random";

/** A shared, deterministic roll keeps every tab and the server on the same weather. */
export const RAIN_CHANCE = 0.18;

export function isRainyDay(profileId: string, growingDay: number): boolean {
  if (!profileId || !Number.isFinite(growingDay)) return false;
  return mulberry32(hashString(`rain:${profileId}:${growingDay}`))() < RAIN_CHANCE;
}

/** The rainy days among yesterday, today and tomorrow, as growing-day numbers. A growing day turns over at
 *  6 AM, so it covers almost all of the farm day of the same number: NPC routines use it as that day's
 *  weather (components/arcade/stackacres-td/npc-walkers.ts). */
export function rainyDaysAround(profileId: string, growingDay: number): number[] {
  return [growingDay - 1, growingDay, growingDay + 1].filter((day) => isRainyDay(profileId, day));
}
