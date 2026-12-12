/**
 * Where the City's river can be fished from: the banks either side of the bridge. Each is a spot of open
 * ground at the water's edge, the way the water lies from it (he casts sideways), and how far out the float
 * may land before it would clear the far bank. The townsfolk fish from the same banks
 * (npc-schedules.ts, the "river" stations), so the two are checked against the map together in
 * city-fishing.test.ts.
 */

import { CAST_MIN_REACH, type CastSide } from "./fishing-cast";

export interface FishingBank {
  anchor: { x: number; y: number };
  side: CastSide;
  /** The furthest the float may land, in map px from the anchor. */
  maxReach: number;
}

export const CITY_BANKS: readonly FishingBank[] = [
  { anchor: { x: 734, y: 394 }, side: "right", maxReach: 76 },
  { anchor: { x: 824, y: 406 }, side: "left", maxReach: 70 },
  { anchor: { x: 718, y: 524 }, side: "right", maxReach: 76 },
];

/** How far out a cast of `power` (0 to 1) lands on this bank: the usual reach, kept short of the far bank. */
export function bankReach(bank: FishingBank, usual: number): number {
  return Math.max(CAST_MIN_REACH, Math.min(usual, bank.maxReach));
}
