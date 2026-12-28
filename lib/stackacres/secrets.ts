/**
 * Hidden spots around the yard. Tapping one counts toward the travelers' "Find hidden spots" steps
 * (`story/quests.ts`), once per spot per UTC day. They hold nothing to collect.
 */

export const HIDDEN_ZONE_IDS = ["wishing-well", "loose-board", "windmill-gear"] as const;

export type HiddenZoneId = (typeof HIDDEN_ZONE_IDS)[number];

export function isHiddenZoneId(value: string): value is HiddenZoneId {
  return (HIDDEN_ZONE_IDS as readonly string[]).includes(value);
}

/** The ledger key that marks a spot as tapped today. */
export function secretZoneAttemptKey(zoneId: HiddenZoneId, utcDay: string): string {
  return `secret-attempt:${zoneId}:${utcDay}`;
}
