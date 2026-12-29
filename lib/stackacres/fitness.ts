/** Fitness: the skill the Community Gym trains, and what it does for the farmer. */

import { energyAt, type StackAcresEnergyAnchor } from "./energy";
import { MAX_SKILL_LEVEL, levelForXp } from "./skills";

export const GYM_STATION_IDS = ["bag", "treadmill", "weights"] as const;
export type GymStationId = (typeof GYM_STATION_IDS)[number];

export function isGymStationId(value: unknown): value is GymStationId {
  return typeof value === "string" && (GYM_STATION_IDS as readonly string[]).includes(value);
}

interface GymStationDef {
  readonly id: GymStationId;
  readonly label: string;
  readonly stage: number;
  readonly energy: number;
  readonly xp: number;
  readonly teachesTo: number;
  readonly doing: string;
}

export const GYM_STATIONS: Readonly<Record<GymStationId, GymStationDef>> = {
  bag: { id: "bag", label: "Punching Bag", stage: 1, energy: 6, xp: 6, teachesTo: 3, doing: "hit the bag" },
  treadmill: { id: "treadmill", label: "Treadmill", stage: 2, energy: 10, xp: 10, teachesTo: 6, doing: "ran the treadmill" },
  weights: { id: "weights", label: "Weights", stage: 3, energy: 14, xp: 14, teachesTo: MAX_SKILL_LEVEL, doing: "lifted" },
};

export const TOO_TIRED_TO_WORK_OUT = "You're too worn out to train. Eat something, or sleep once it's evening.";

type WorkOutBlock =
  | { readonly kind: "closed"; readonly stage: number }
  | { readonly kind: "outgrown"; readonly teachesTo: number }
  | { readonly kind: "tired" };

export function workOutBlock(input: { station: GymStationId; gymStage: number; level: number; energy: number }): WorkOutBlock | null {
  const def = GYM_STATIONS[input.station];
  if (input.gymStage < def.stage) return { kind: "closed", stage: def.stage };
  if (input.level >= def.teachesTo) return { kind: "outgrown", teachesTo: def.teachesTo };
  if (input.energy < def.energy) return { kind: "tired" };
  return null;
}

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

const FITNESS_DRAIN_PER_LEVEL = 0.05;

export function drainedEnergy(base: number, fitnessLevel: number): number {
  const level = Math.max(0, Math.min(MAX_SKILL_LEVEL, Math.trunc(Number.isFinite(fitnessLevel) ? fitnessLevel : 0)));
  return Math.max(1, Math.round(base * (1 - FITNESS_DRAIN_PER_LEVEL * level)));
}

/** Whether the farmer has the energy for something that costs `base` before Fitness is counted. */
export function hasEnergyFor(energy: StackAcresEnergyAnchor | null, base: number, fitnessXp: number, nowMs: number): boolean {
  return energyAt(energy, new Date(nowMs)) >= drainedEnergy(base, levelForXp(fitnessXp));
}
