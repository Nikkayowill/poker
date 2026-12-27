/** What the story engine listens for. */

import type { StackAcresStock } from "../catalogue";
import type { FishSpecies } from "../fishing";
import type { RecipeId } from "../recipes";
import type { HiddenZoneId } from "../secrets";
import type { SectorId } from "../sectors";
import type { QuestPlaceId } from "./places";

export type StoryEvent =
  | { readonly kind: "harvested"; readonly stock: StackAcresStock; readonly count: number }
  | { readonly kind: "watered"; readonly count: number }
  | { readonly kind: "fed"; readonly count: number }
  | { readonly kind: "cared"; readonly count: number }
  | { readonly kind: "feed-bought"; readonly servings: number }
  | { readonly kind: "processed"; readonly recipe: RecipeId; readonly count: number }
  | { readonly kind: "fish-caught"; readonly species: FishSpecies }
  | { readonly kind: "secret-zone-tapped"; readonly zoneId: HiddenZoneId }
  | { readonly kind: "sector-cleared"; readonly sector: SectorId }
  | { readonly kind: "soil-placed"; readonly count: number }
  | { readonly kind: "contract-fulfilled" }
  | { readonly kind: "place-reached"; readonly placeId: QuestPlaceId }
  | { readonly kind: "wood-chopped"; readonly count: number }
  | { readonly kind: "stone-mined"; readonly count: number }
  | { readonly kind: "forage-picked"; readonly count: number };

