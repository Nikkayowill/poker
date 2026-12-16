/**
 * Where the City's harbour basin can be fished from: the pier in the south-east. Each is a spot of open
 * ground at the water's edge, the way the water lies from it, and how far out the float may land. The
 * townsfolk fish from the same pier spots, so both are checked against the map in city-fishing.test.ts.
 */

import { CAST_MIN_REACH, type CastSide } from "./fishing-cast";

export interface FishingBank {
  anchor: { x: number; y: number };
  side: CastSide;
  /** The furthest the float may land, in map px from the anchor. */
  maxReach: number;
}

export const CITY_BANKS: readonly FishingBank[] = [
  { anchor: { x: 812, y: 920 }, side: "right", maxReach: 76 },
  { anchor: { x: 812, y: 936 }, side: "right", maxReach: 76 },
  { anchor: { x: 788, y: 984 }, side: "left", maxReach: 76 },
];

/** How far out a cast of `power` (0 to 1) lands on this bank: the usual reach, kept short of the far bank. */
export function bankReach(bank: FishingBank, usual: number): number {
  return Math.max(CAST_MIN_REACH, Math.min(usual, bank.maxReach));
}
