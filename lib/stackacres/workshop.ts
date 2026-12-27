/** What the Workshop sheet derives from the farm before it draws. */

import { isMachineDone, type MachineKind, type StackAcresMachineSnapshot } from "./machines";

export function machineOfKind<T extends Pick<StackAcresMachineSnapshot, "kind">>(
  machines: readonly T[],
  kind: MachineKind,
): T | null {
  return machines.find((machine) => machine.kind === kind) ?? null;
}

export function finishedMachineCount(
  machines: readonly Pick<StackAcresMachineSnapshot, "status" | "readyAt">[],
  nowMs: number,
): number {
  const now = new Date(nowMs);
  return machines.filter((machine) => isMachineDone(machine, now)).length;
}

export function workDue(
  machines: readonly Pick<StackAcresMachineSnapshot, "status" | "readyAt">[],
  nowMs: number,
): boolean {
  return finishedMachineCount(machines, nowMs) > 0;
}
