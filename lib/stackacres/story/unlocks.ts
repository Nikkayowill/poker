/**
 * When a traveler is willing to talk to the player. Derived from permanent farm facts, never stored; the server
 * and client run the same functions.
 */

import {
  STACKACRES_MAX_MILESTONE,
  STACKACRES_QUEST_LABELS,
  nextReachableStackAcresMilestone,
  nextStackAcresMilestone,
  stackacresMilestone,
  stackacresQuestFlags,
  type StackAcresQuestFlag,
  type StackAcresShopProgress,
} from "../shop-locks";

export type StoryUnlock =
  | { readonly kind: "always" }
  | { readonly kind: "milestone"; readonly count: number }
  | { readonly kind: "flag"; readonly flag: StackAcresQuestFlag };

export type StoryProgress = StackAcresShopProgress;

export const STORY_MAX_LEVEL = 1 + STACKACRES_MAX_MILESTONE;

export function storyLevel(progress: StackAcresShopProgress): number {
  return 1 + stackacresMilestone(progress);
}

export function levelUnlock(level: number): StoryUnlock {
  if (!Number.isInteger(level) || level < 1 || level > STORY_MAX_LEVEL) {
    throw new Error(`story level out of range: ${level}`);
  }
  return level === 1 ? { kind: "always" } : { kind: "milestone", count: level - 1 };
}

export function storyUnlockMet(unlock: StoryUnlock, progress: StoryProgress): boolean {
  switch (unlock.kind) {
    case "always":
      return true;
    case "milestone":
      return stackacresMilestone(progress) >= unlock.count;
    case "flag":
      return stackacresQuestFlags(progress).has(unlock.flag);
  }
}

export function storyUnlockHint(unlock: StoryUnlock, progress: StoryProgress): string | null {
  if (storyUnlockMet(unlock, progress)) return null;
  switch (unlock.kind) {
    case "always":
      return null;
    case "milestone": {
      const next = nextReachableStackAcresMilestone(progress) ?? nextStackAcresMilestone(progress);
      if (next === null) throw new Error("milestone unlock unmet with every flag earned");
      return STACKACRES_QUEST_LABELS[next];
    }
    case "flag":
      return STACKACRES_QUEST_LABELS[unlock.flag];
  }
}
