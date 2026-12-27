/**
 * Named spots a quest can send the player to. The server trusts the client-reported id, so nothing here may pay
 * Gold.
 */

import type { WorldRect } from "../world";
import { yardRect } from "../yard";

export const QUEST_PLACE_IDS = ["ray_porch"] as const;

export type QuestPlaceId = (typeof QUEST_PLACE_IDS)[number];

export function isQuestPlaceId(value: string): value is QuestPlaceId {
  return (QUEST_PLACE_IDS as readonly string[]).includes(value);
}

export interface QuestPlaceDef {
  readonly id: QuestPlaceId;
  readonly label: string;
  readonly bounds: WorldRect;
}

export const QUEST_PLACES: readonly QuestPlaceDef[] = [
  {
    id: "ray_porch",
    label: "Ray's Porch",
    bounds: yardRect(80, -60, 22, 22),
  },
];

