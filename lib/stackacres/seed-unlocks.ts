/** Which building opens each crop's seeds at Cora’s stall, so a seed never appears before the reason to grow it. */

import { STACKACRES_CATALOGUE, type StackAcresCrop } from "./catalogue";
import { MACHINE_CATALOGUE, type MachineKind } from "./machines";

const SEED_UNLOCKS: Readonly<Record<StackAcresCrop, readonly MachineKind[]>> = {
  potato: ["stew_pot"],
  carrot: [],
  onion: ["stew_pot"],
  lettuce: ["counter"],
  spinach: ["counter"],
  radish: ["counter"],
  cabbage: ["counter"],
  corn: ["mill"],
  green_bean: ["mill"],
  tomato: ["stew_pot", "counter"],
  pepper: ["stew_pot", "counter"],
  bell_pepper: ["stew_pot", "counter"],
  celery: ["stew_pot", "counter"],
  eggplant: ["oven"],
  broccoli: ["oven"],
  wheat: [],
};

function missingForSeed(crop: StackAcresCrop, built: ReadonlySet<MachineKind>): MachineKind[] {
  return SEED_UNLOCKS[crop].filter((kind) => !built.has(kind));
}

export function isSeedUnlocked(crop: StackAcresCrop, built: ReadonlySet<MachineKind>): boolean {
  return missingForSeed(crop, built).length === 0;
}

/** Whether the crop waited on a building, so having its seed is news. */
export function openedByBuilding(crop: StackAcresCrop): boolean {
  return SEED_UNLOCKS[crop].length > 0;
}

export function seedLockLine(crop: StackAcresCrop, built: ReadonlySet<MachineKind>): string | null {
  const missing = missingForSeed(crop, built);
  if (missing.length === 0) return null;
  const names = missing.map((kind) => `the ${MACHINE_CATALOGUE[kind].label}`).join(" and ");
  return `Build ${names} to unlock`;
}

export function seedLockedMessage(crop: StackAcresCrop, built: ReadonlySet<MachineKind>): string {
  const line = seedLockLine(crop, built) ?? "";
  return `${STACKACRES_CATALOGUE[crop].label} seed is locked. ${line}.`;
}

function opensLine(crops: readonly StackAcresCrop[]): string | null {
  if (crops.length === 0) return null;
  const labels = crops.map((crop) => STACKACRES_CATALOGUE[crop].label);
  const list = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
  return `Opens ${list} seeds`;
}

export function seedsOpenedBy(kinds: readonly MachineKind[], built: ReadonlySet<MachineKind>): string | null {
  const without = new Set([...built].filter((kind) => !kinds.includes(kind)));
  const crops = (Object.keys(SEED_UNLOCKS) as StackAcresCrop[]).filter(
    (crop) => SEED_UNLOCKS[crop].length > 0 && isSeedUnlocked(crop, built) && !isSeedUnlocked(crop, without),
  );
  return opensLine(crops);
}

export function seedsOpenedLine(kind: MachineKind, built: ReadonlySet<MachineKind> = new Set()): string | null {
  const after = new Set([...built, kind]);
  const immediate = seedsOpenedBy([kind], after);
  const joint = (Object.keys(SEED_UNLOCKS) as StackAcresCrop[]).filter(
    (crop) => SEED_UNLOCKS[crop].includes(kind) && !isSeedUnlocked(crop, after),
  );
  if (!joint.length) return immediate;
  const other = missingForSeed(joint[0], after).map((key) => MACHINE_CATALOGUE[key].label).join(" and ");
  const labels = joint.map((crop) => STACKACRES_CATALOGUE[crop].label).join(", ");
  return `${immediate}. Also needs the ${other} for ${labels}`;
}
