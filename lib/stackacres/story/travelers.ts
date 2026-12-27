/** The active traveler cast. */

import type { StoryItemId } from "./items";
import { levelUnlock, type StoryUnlock } from "./unlocks";

export const TRAVELER_IDS = ["ivy"] as const;

export type TravelerId = (typeof TRAVELER_IDS)[number];

export function isTravelerId(value: unknown): value is TravelerId {
  return typeof value === "string" && (TRAVELER_IDS as readonly string[]).includes(value);
}

export interface TravelerDef {
  readonly name: string;
  readonly title: string;
  readonly origin: string;
  readonly unlock: StoryUnlock;
  readonly reward: StoryItemId;
}

export const TRAVELER_CATALOGUE: Readonly<Record<TravelerId, TravelerDef>> = {
  ivy: {
    name: "Beara",
    title: "The Nursery Programmer",
    origin: "A greenhouse simulation where every seed was a tidy square and every cross was a lookup table.",
    unlock: levelUnlock(4),
    reward: "hyperdense_square_seeds",
  },
};

export type PortraitExpression = "neutral" | "happy" | "sad" | "surprised" | "thinking" | "love";

export function travelerPortrait(id: string, expression: PortraitExpression): string {
  return `/stackacres-td/portraits/${id}-${expression}.png`;
}
