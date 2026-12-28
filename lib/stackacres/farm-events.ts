/** Things a farm did that the Farm Board counts toward its jobs. The server records them as each action lands. */

import type { StackAcresStock } from "./catalogue";
import type { FishSpecies } from "./fishing";
import type { RecipeId } from "./recipes";

export type FarmEvent =
  | { readonly kind: "harvested"; readonly stock: StackAcresStock; readonly count: number }
  | { readonly kind: "watered"; readonly count: number }
  | { readonly kind: "fed"; readonly count: number }
  | { readonly kind: "processed"; readonly recipe: RecipeId; readonly count: number }
  | { readonly kind: "fish-caught"; readonly species: FishSpecies }
  | { readonly kind: "contract-fulfilled" }
  | { readonly kind: "place-reached"; readonly placeId: QuestPlaceId }
  | { readonly kind: "wood-chopped"; readonly count: number }
  | { readonly kind: "stone-mined"; readonly count: number }
  | { readonly kind: "forage-picked"; readonly count: number };

/** Named stops a job can ask for. The client says when one is reached, so the Farm Board's small reward is the most it may pay. */
export const QUEST_PLACE_IDS = ["ray_porch"] as const;

export type QuestPlaceId = (typeof QUEST_PLACE_IDS)[number];

export function isQuestPlaceId(value: string): value is QuestPlaceId {
  return (QUEST_PLACE_IDS as readonly string[]).includes(value);
}

/** Said to the player. Talking to Ray is what counts, wherever he is that hour. */
export const QUEST_PLACE_JOBS: Readonly<Record<QuestPlaceId, string>> = { ray_porch: "Talk to Ray" };
