/** What the hunting actions answer with, shared by the server and the browser. */

import type { WoodsEncounter } from "./deep-woods";
import type { ShotFoul } from "./hunt-words";
import type { HarvestYield, HuntingWeapon, OwnedWeapons, QuarrySpecies, ShotQuality } from "./hunting";

export interface HuntView {
  tagsLeft: number;
  daysLeft: number;
  tagPrice: number;
  perWeek: number;
  quietMs: number;
  /** Which weapons he has bought. */
  owned: OwnedWeapons;
}

export interface HuntStarted {
  attemptId: string;
  encounter?: WoodsEncounter;
  species: QuarrySpecies;
  weapon: HuntingWeapon;
  level: number;
  seed: number;
  assist: boolean;
}

export interface ShotOutcome {
  zone: ShotQuality | "bad" | "miss";
  /** A young one, or a wounding hit: nothing comes home. */
  foul?: ShotFoul;
  species: QuarrySpecies;
  /** The stalk and the arrow, 0 to 100 each, as the server scored them. */
  stalk: number;
  shot: number;
  /** Set on a clean harvest. */
  harvest?: HarvestYield;
  spooked?: string;
  xp: number;
}
