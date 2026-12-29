/** Where the City's harbour basin can be fished from: the pier west of the road bridge. */

import { CAST_MIN_REACH, type CastSide } from "./fishing-cast";

export interface FishingBank {
  anchor: { x: number; y: number };
  side: CastSide;
  maxReach: number;
}

export const CITY_BANKS: readonly FishingBank[] = [
  { anchor: { x: 812, y: 920 }, side: "right", maxReach: 76 },
  { anchor: { x: 812, y: 936 }, side: "right", maxReach: 76 },
  { anchor: { x: 788, y: 984 }, side: "left", maxReach: 76 },
];

export function bankReach(bank: FishingBank, usual: number): number {
  return Math.max(CAST_MIN_REACH, Math.min(usual, bank.maxReach));
}
