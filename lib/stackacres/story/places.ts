/** Named stops a job can ask for. The client says when one is reached, so the Farm Board's small reward is the most it may pay. */

export const QUEST_PLACE_IDS = ["ray_porch"] as const;

export type QuestPlaceId = (typeof QUEST_PLACE_IDS)[number];

export function isQuestPlaceId(value: string): value is QuestPlaceId {
  return (QUEST_PLACE_IDS as readonly string[]).includes(value);
}

/** Said to the player. Talking to Ray is what counts, wherever he is that hour. */
export const QUEST_PLACE_JOBS: Readonly<Record<QuestPlaceId, string>> = { ray_porch: "Talk to Ray" };
