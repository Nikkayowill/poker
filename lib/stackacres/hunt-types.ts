/**
 * What the hunting actions answer with, shared by the server
 * (lib/server/stackacres-service.ts) and the browser so the two cannot
 * drift. Types only.
 */

import type { AimZone } from "./hunt-aim";
import type { HarvestYield, HuntingWeapon, QuarrySpecies } from "./hunting";

/** The Hunting Tag counter, as the browser is told it. */
export interface HuntView {
  /** Tags still on sale this game week. */
  tagsLeft: number;
  /** Game days until the week turns over and tags go on sale again. */
  daysLeft: number;
  tagPrice: number;
  perWeek: number;
  /** Real milliseconds the woods stay quiet, 0 when they are not. */
  quietMs: number;
}

/** What a started hunt tells the browser. `blocked` is why there is nothing to stalk. */
export interface HuntStarted {
  species: QuarrySpecies;
  mature: boolean;
  weapon: HuntingWeapon;
  /** Hunting level, for the stalk and the ring. */
  level: number;
  /** Absent when `blocked`: there is no shot to take. */
  attemptId?: string;
  seed?: number;
  assist: boolean;
  blocked?: string;
}

export interface ShotOutcome {
  zone: AimZone;
  species: QuarrySpecies;
  /** Set on a clean harvest. */
  harvest?: HarvestYield;
  /** Set when the shot was spooked or the tag was already spent. */
  spooked?: string;
  xp: number;
}
