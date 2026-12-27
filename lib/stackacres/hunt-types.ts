/** What the hunting actions answer with, shared by the server and the browser. */

import type { AimZone } from "./hunt-aim";
import type { HarvestYield, HuntingWeapon, QuarrySpecies } from "./hunting";

export interface HuntView {
  tagsLeft: number;
  daysLeft: number;
  tagPrice: number;
  perWeek: number;
  quietMs: number;
}

export interface HuntStarted {
  species: QuarrySpecies;
  mature: boolean;
  weapon: HuntingWeapon;
  level: number;
  attemptId?: string;
  seed?: number;
  assist: boolean;
  blocked?: string;
}

export interface ShotOutcome {
  zone: AimZone;
  species: QuarrySpecies;
  harvest?: HarvestYield;
  spooked?: string;
  xp: number;
}
