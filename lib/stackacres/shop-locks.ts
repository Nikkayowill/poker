/**
 * Equipment and supplies, gated on what the farm has done. Flags are derived, so build one only on a fact that cannot go away.
 * The server evaluates a lock before any Gold moves; the client renders the same functions.
 */

import type { SectorId } from "./sectors";

export const STACKACRES_QUEST_FLAGS = [
  "crop_fields_unlocked",
  "town_trusted",
  "cleared_wallow",
  "greenhouse_raised",
  "cleared_oxfields",
] as const;

export type StackAcresQuestFlag = (typeof STACKACRES_QUEST_FLAGS)[number];

export const STACKACRES_QUEST_LABELS: Readonly<Record<StackAcresQuestFlag, string>> = {
  crop_fields_unlocked: "Dig a bed on cleared land beyond the Homestead yard",
  town_trusted: "Earn Influence from a Farm Board job or a Supply Board delivery",
  cleared_wallow: "Rent or buy a Sheep",
  greenhouse_raised: "Raise the Greenhouse",
  cleared_oxfields: "Rent or buy a Cow",
};

export interface StackAcresShopProgress {
  readonly sectors: readonly SectorId[];
  readonly influence: number;
  readonly greenhouseBuilt: boolean;
  readonly cropFieldsUnlocked: boolean;
}

export function stackacresQuestFlags(
  progress: StackAcresShopProgress,
): ReadonlySet<StackAcresQuestFlag> {
  const earned = new Set<StackAcresQuestFlag>();
  if (progress.cropFieldsUnlocked) earned.add("crop_fields_unlocked");
  if (progress.sectors.includes("wallow")) earned.add("cleared_wallow");
  if (progress.sectors.includes("oxfields")) earned.add("cleared_oxfields");
  if (progress.influence > 0) earned.add("town_trusted");
  if (progress.greenhouseBuilt) earned.add("greenhouse_raised");
  return earned;
}

export const STACKACRES_MAX_MILESTONE = STACKACRES_QUEST_FLAGS.length;

/** Counts flags held, not the leading run: the Greenhouse and first town order can come in any order. */
export function stackacresMilestone(progress: StackAcresShopProgress): number {
  return stackacresQuestFlags(progress).size;
}

export function nextStackAcresMilestone(
  progress: StackAcresShopProgress,
): StackAcresQuestFlag | null {
  const earned = stackacresQuestFlags(progress);
  return STACKACRES_QUEST_FLAGS.find((flag) => !earned.has(flag)) ?? null;
}

export interface StackAcresShopLock {
  readonly requiredQuestFlag?: StackAcresQuestFlag;
  readonly minimumMilestone?: number;
}

interface StackAcresShopLockState {
  readonly isUnlocked: boolean;
  readonly lockHint: string | null;
}

const OPEN: StackAcresShopLockState = { isUnlocked: true, lockHint: null };

export function evaluateStackAcresShopLock(
  entry: StackAcresShopLock,
  progress: StackAcresShopProgress,
): StackAcresShopLockState {
  const required = Math.max(0, Math.trunc(entry.minimumMilestone ?? 0));
  if (!entry.requiredQuestFlag && required === 0) return OPEN;

  const earned = stackacresQuestFlags(progress);
  const milestone = earned.size;

  if (entry.requiredQuestFlag && !earned.has(entry.requiredQuestFlag)) {
    return {
      isUnlocked: false,
      lockHint: `Requires: ${STACKACRES_QUEST_LABELS[entry.requiredQuestFlag]}`,
    };
  }

  if (milestone < required) {
    const next = nextStackAcresMilestone(progress);
    const suffix = next ? `. Next: ${STACKACRES_QUEST_LABELS[next]}` : "";
    const noun = required === 1 ? "milestone" : "milestones";
    return {
      isUnlocked: false,
      lockHint: `Requires ${required} farm ${noun} (${milestone} done)${suffix}`,
    };
  }

  return OPEN;
}

export function stackacresShopLockRefusal(label: string, state: StackAcresShopLockState): string {
  const hint = state.lockHint ?? "Not yet.";
  return `The ${label} is locked. ${hint}.`;
}
