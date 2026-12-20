/**
 * Fitness: the skill the Community Gym trains, and what it does for the farmer.
 *
 * A fitter farmer gets worn out more slowly: every level cuts 5% off what hard work costs in energy, down to half at
 * level 10. Axe swings, clearing land, casting a line and stalking game all read this. Working out itself never gets
 * cheaper, so the Gym stays a real trade against a day's farming.
 *
 * The Gym is a fixer-upper. Each repair stage (./revival.ts) opens one more station, and each station only trains
 * Fitness up to its own level, so a new farmer starts small on the bag and has to keep fixing the place up to get
 * strong. Gold enters nowhere here: the repairs are the Gold sink, and a workout costs only energy.
 *
 * Pure and renderer-free. The server's `workOutAtGym` writes the energy and XP; the Gym zones and the Journal read this.
 */

import { MAX_SKILL_LEVEL } from "./skills";

export const GYM_STATION_IDS = ["bag", "treadmill", "weights"] as const;
export type GymStationId = (typeof GYM_STATION_IDS)[number];

export function isGymStationId(value: unknown): value is GymStationId {
  return typeof value === "string" && (GYM_STATION_IDS as readonly string[]).includes(value);
}

export interface GymStationDef {
  readonly id: GymStationId;
  readonly label: string;
  /** The Gym repair stage (./revival.ts) this station opens at. */
  readonly stage: number;
  /** Energy one session takes. */
  readonly energy: number;
  /** Fitness XP one session earns. */
  readonly xp: number;
  /** The Fitness level this station stops teaching at, so the next one has to be unlocked to go further. */
  readonly teachesTo: number;
  /** What the farmer is doing, for the message after a session. */
  readonly doing: string;
}

export const GYM_STATIONS: Readonly<Record<GymStationId, GymStationDef>> = {
  bag: { id: "bag", label: "Punching Bag", stage: 1, energy: 6, xp: 6, teachesTo: 3, doing: "hit the bag" },
  treadmill: { id: "treadmill", label: "Treadmill", stage: 2, energy: 10, xp: 10, teachesTo: 6, doing: "ran the treadmill" },
  weights: { id: "weights", label: "Weights", stage: 3, energy: 14, xp: 14, teachesTo: MAX_SKILL_LEVEL, doing: "lifted" },
};

/** What a worn-out farmer is told at a station. */
export const TOO_TIRED_TO_WORK_OUT = "You're too worn out to train. Eat something, or sleep once it's evening.";

export type WorkOutBlock =
  | { readonly kind: "closed"; readonly stage: number }
  | { readonly kind: "outgrown"; readonly teachesTo: number }
  | { readonly kind: "tired" };

/**
 * Why a session can't happen, or null when it can. `gymStage` is how far the Gym has been repaired, `level` the farmer's
 * Fitness level and `energy` what they have right now. Checked in this order so the answer names the first thing in the way.
 */
export function workOutBlock(input: { station: GymStationId; gymStage: number; level: number; energy: number }): WorkOutBlock | null {
  const def = GYM_STATIONS[input.station];
  if (input.gymStage < def.stage) return { kind: "closed", stage: def.stage };
  if (input.level >= def.teachesTo) return { kind: "outgrown", teachesTo: def.teachesTo };
  if (input.energy < def.energy) return { kind: "tired" };
  return null;
}

/** The words for a blocked session, as the farmer reads them at the station. */
export function workOutBlockMessage(station: GymStationId, block: WorkOutBlock): string {
  const def = GYM_STATIONS[station];
  switch (block.kind) {
    case "closed":
      return block.stage <= 1
        ? "The Gym is still a fixer-upper. Fix it up first, then the bag is yours."
        : `The ${def.label} isn't fixed up yet. Repair the Gym to stage ${block.stage} first.`;
    case "outgrown":
      return block.teachesTo >= MAX_SKILL_LEVEL
        ? "You can't get any fitter. You're as good as it gets."
        : `The ${def.label} can't teach you any more. Fix up the Gym to reach the next one.`;
    case "tired":
      return TOO_TIRED_TO_WORK_OUT;
  }
}

/** Share of hard work's energy cost a farmer at this Fitness level still pays. */
export const FITNESS_DRAIN_PER_LEVEL = 0.05;

/** The energy a piece of hard work takes, from its base cost, for a farmer at this Fitness level. Never under 1. */
export function drainedEnergy(base: number, fitnessLevel: number): number {
  const level = Math.max(0, Math.min(MAX_SKILL_LEVEL, Math.trunc(Number.isFinite(fitnessLevel) ? fitnessLevel : 0)));
  return Math.max(1, Math.round(base * (1 - FITNESS_DRAIN_PER_LEVEL * level)));
}
