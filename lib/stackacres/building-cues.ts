/** What is finished and waiting INSIDE a building. */

import { buildPlace, type BuildPlace } from "./build-cost";
import { isMachineDone, type StackAcresMachineSnapshot } from "./machines";

type BuildingDoor = "workshop" | "farmhouse";

const DOOR: Readonly<Record<BuildPlace, BuildingDoor>> = { Workshop: "workshop", House: "farmhouse" };

interface BuildingCue {
  readonly door: BuildingDoor;
  readonly line: string;
  readonly where: BuildPlace;
}

export interface BuildingCueInput {
  readonly machines: readonly StackAcresMachineSnapshot[];
  readonly nowMs: number;
}

export function finishedRunCount(
  machines: readonly StackAcresMachineSnapshot[],
  place: BuildPlace,
  nowMs: number,
): number {
  const now = new Date(nowMs);
  return machines.filter(
    (machine) => buildPlace(machine.kind) === place && isMachineDone(machine, now),
  ).length;
}

export function roomHasMachines(machines: readonly StackAcresMachineSnapshot[], place: BuildPlace): boolean {
  return machines.some((machine) => buildPlace(machine.kind) === place);
}

export function buildingCues(input: BuildingCueInput): readonly BuildingCue[] {
  const cues: BuildingCue[] = [];

  for (const place of ["Workshop", "House"] as const) {
    const finished = finishedRunCount(input.machines, place, input.nowMs);
    if (finished === 0) continue;
    const room = place === "Workshop" ? "the Workshop" : "the kitchen";
    cues.push({
      door: DOOR[place],
      where: place,
      line:
        finished === 1
          ? `Something in ${room} has finished and is waiting to be taken.`
          : `${finished} things in ${room} have finished and are waiting to be taken.`,
    });
  }

  return cues;
}
