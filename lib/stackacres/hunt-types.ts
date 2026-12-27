/**
 * What the hunting actions answer with, shared by the server
 * (lib/server/stackacres-service.ts) and the browser so the two cannot
 * drift. Types only.
 */

import type { HarvestYield, HuntingWeapon, QuarrySpecies, ShotQuality } from "./hunting";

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

/** A hunt the server has begun: whose trail it is, and what the shot will be played with. */
export interface HuntStarted {
  attemptId: string;
  species: QuarrySpecies;
  weapon: HuntingWeapon;
  /** Hunting level, for the shot. */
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
  /** Set when it got away: the arrows went wide, or there was no tag left for it. */
  spooked?: string;
  xp: number;
}
