/** Whose own story the farmer can follow, and how close a friend they must be for each chapter. */

import type { NpcId } from "./friendship";

const STEPS = [9, 24, 45, 75] as const;

export const STORY_CHAPTERS: Readonly<Partial<Record<NpcId, readonly number[]>>> = {
  ray: STEPS,
  ivy: STEPS,
  pierre: STEPS,
  jonah: STEPS,
  ada: STEPS,
  bruno: STEPS,
  dev: STEPS,
  kiko: STEPS,
  elsie: STEPS,
  gemma: STEPS,
  rhea: STEPS,
  yusuf: STEPS,
  luis: STEPS,
  pablo: STEPS,
  quinn: STEPS,
  maya: STEPS,
  uma: STEPS,
  vince: STEPS,
};

export interface StoryProgress {
  points: number;
  /** Chapters heard, or null when this save can't record them. */
  storyChapter: number | null;
  /** Heard one already this UTC day. */
  storyToday: boolean;
}

/** Offer one chapter a day. While saving, hide the scene without changing the last confirmed progress. */
export function chapterReady(npc: NpcId, { points, storyChapter, storyToday }: StoryProgress, saving = false): number | null {
  if (saving || storyChapter === null || storyToday) return null;
  const needed = STORY_CHAPTERS[npc]?.[storyChapter];
  return needed !== undefined && points >= needed ? storyChapter + 1 : null;
}

/** What a chapter changes in town starts the day after it is heard, so nobody moves while they are talking. */
export function chaptersSettled({ storyChapter, storyToday }: StoryProgress): number {
  return Math.max(0, (storyChapter ?? 0) - (storyToday ? 1 : 0));
}
