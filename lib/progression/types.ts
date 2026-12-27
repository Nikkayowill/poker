import type { RankProgress } from "./rank";
import type { SoloEarningsSummary } from "./solo-earnings";

/** Wire types live here because the store behind them is server-only. */

export interface ProgressionSnapshot extends RankProgress {
  lifetimeWagered: number;
  soloEarnings: SoloEarningsSummary;
  streak: number;
  /** The UTC day of the last claim (YYYY-MM-DD), or null. */
  lastClaimDay: string | null;
}

/** Derived on the server so the menu and the claim route cannot disagree. */
export interface DailyClaimPreview {
  baseGrant: number;
  claimedToday: boolean;
  streak: number;
  multiplier: number;
  nextAmount: number;
}

export interface ProgressionPayload {
  progression: ProgressionSnapshot;
  daily: DailyClaimPreview;
}
