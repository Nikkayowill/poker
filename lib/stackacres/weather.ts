import { hashString, mulberry32 } from "@/lib/seeded-random";

/** A shared, deterministic roll keeps every tab and the server on the same weather. */
export const RAIN_CHANCE = 0.18;

export function isRainyDay(profileId: string, growingDay: number): boolean {
  if (!profileId || !Number.isFinite(growingDay)) return false;
  return mulberry32(hashString(`rain:${profileId}:${growingDay}`))() < RAIN_CHANCE;
}
