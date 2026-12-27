/** What is finished and waiting INSIDE a building. */

import type { VatContainer } from "./aging";
import { buildPlace, type BuildPlace } from "./build-cost";
import { isMachineDone, type MachineKind, type StackAcresMachineSnapshot } from "./machines";

export type BuildingDoor = "workshop" | "farmhouse";

const DOOR: Readonly<Record<BuildPlace, BuildingDoor>> = { Workshop: "workshop", House: "farmhouse" };

/**
 * The vat and the cellar hold their readiness on their own container, not on the machine row, so they get their
 * own lines below and are left out of the finished-run count to avoid saying it twice.
 */
const OWN_LINE: ReadonlySet<MachineKind> = new Set<MachineKind>(["vat", "cellar"]);

export interface BuildingCue {
  readonly door: BuildingDoor;
  readonly line: string;
  readonly where: BuildPlace;
}

export interface BuildingCueInput {
  readonly machines: readonly StackAcresMachineSnapshot[];
  readonly vat: Pick<VatContainer, "status"> | null;
  readonly cellar: Pick<VatContainer, "status"> | null;
  readonly nowMs: number;
}

export function finishedRunCount(
  machines: readonly StackAcresMachineSnapshot[],
  place: BuildPlace,
  nowMs: number,
): number {
  const now = new Date(nowMs);
  return machines.filter(
    (machine) => !OWN_LINE.has(machine.kind) && buildPlace(machine.kind) === place && isMachineDone(machine, now),
  ).length;
}

export function roomHasMachines(machines: readonly StackAcresMachineSnapshot[], place: BuildPlace): boolean {
  return machines.some((machine) => !OWN_LINE.has(machine.kind) && buildPlace(machine.kind) === place);
}

export function buildingCues(input: BuildingCueInput): readonly BuildingCue[] {
  const cues: BuildingCue[] = [];

  if (input.cellar?.status === "collectible") {
    cues.push({ door: "farmhouse", where: "House", line: "The jars in the cellar have finished aging." });
  }
  if (input.vat?.status === "collectible") {
    cues.push({ door: "workshop", where: "Workshop", line: "There's a batch sitting ready in the vat." });
  }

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
