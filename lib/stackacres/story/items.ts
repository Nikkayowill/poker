/** The traveler keepsakes. Never Gold-valued, sold, traded or swept by a harvest. */

export const STORY_ITEM_IDS = ["hyperdense_square_seeds"] as const;

export type StoryItemId = (typeof STORY_ITEM_IDS)[number];

export function isStoryItemId(value: unknown): value is StoryItemId {
  return typeof value === "string" && (STORY_ITEM_IDS as readonly string[]).includes(value);
}

interface StoryItemDef {
  label: string;
  blurb: string;
  icon: string;
}

export const STORY_ITEM_CATALOGUE: Readonly<Record<StoryItemId, StoryItemDef>> = {
  hyperdense_square_seeds: {
    label: "Hyperdense Square Seeds",
    blurb: "Beara's keepsake. These can't be planted. Each one is a perfect square and refuses to explain how.",
    icon: "🌱",
  },
};
