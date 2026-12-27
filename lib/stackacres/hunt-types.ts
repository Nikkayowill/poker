/** What the hunting actions answer with, shared by the server and the browser. */

import type { HarvestYield, HuntingWeapon, QuarrySpecies, ShotQuality } from "./hunting";

export interface HuntView {
  tagsLeft: number;
  daysLeft: number;
  tagPrice: number;
  perWeek: number;
  quietMs: number;
}

export interface HuntStarted {
  attemptId: string;
  species: QuarrySpecies;
  weapon: HuntingWeapon;
  level: number;
  seed: number;
  assist: boolean;
}

export interface ShotOutcome {
  zone: ShotQuality | "miss";
  species: QuarrySpecies;
  /** The stalk and the arrow, 0 to 100 each, as the server scored them. */
  stalk: number;
  shot: number;
  /** Set on a clean harvest. */
  harvest?: HarvestYield;
  spooked?: string;
  xp: number;
}
