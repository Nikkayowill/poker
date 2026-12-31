/** A friend from town who walks out to the farm for a while, on some days. */

import { hashString } from "@/lib/seeded-random";

/** Everyone who takes gifts and lives in town. Ray, Beara and Pierre are on the farm already. */
export const VISITORS = [
  "ada", "bruno", "dev", "elsie", "gemma", "jonah", "kiko", "rhea", "vince", "yusuf", "luis", "pablo", "quinn", "maya", "uma",
] as const;

/** They set out at this hour and are back in town for the next thing in their day after `VISIT_TO`. */
export const VISIT_FROM = 9;
export const VISIT_TO = 13;

/** Church day and market day keep everyone in town. */
const TOWN_DAYS = new Set([0, 6]);

/**
 * Who comes out to the farm on this farm day, if anyone: one friend, on about one ordinary day in three. It is
 * worked out from the day alone, so every device agrees, and only ever picks someone who is already a friend.
 */
export function visitorOn(day: number, friends: readonly string[]): string | null {
  const whole = Math.floor(day);
  if (friends.length === 0 || TOWN_DAYS.has(((whole % 7) + 7) % 7)) return null;
  const roll = hashString(`visit:${whole}`);
  if (roll % 3 !== 0) return null;
  return [...friends].sort()[Math.floor(roll / 3) % friends.length];
}
