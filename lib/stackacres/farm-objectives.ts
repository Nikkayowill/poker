/** What a Farm Board job asks for, how an event moves it, and how it reads. */

import { buildPlace } from "./build-cost";
import { isLivestock, isStackAcresCrop } from "./catalogue";
import { ENERGY_REGEN_CAP } from "./energy";
import { QUEST_PLACE_JOBS, type FarmEvent, type QuestPlaceId } from "./farm-events";
import { machineItemLabel } from "./machine-items";
import { RECIPE_CATALOGUE, type RecipeId } from "./recipes";

export type FarmObjective =
  | { readonly kind: "harvest-any-crop"; readonly target: number }
  | { readonly kind: "collect-livestock"; readonly target: number }
  | { readonly kind: "water"; readonly target: number }
  | { readonly kind: "feed"; readonly target: number }
  | { readonly kind: "process"; readonly recipe: RecipeId; readonly target: number }
  | { readonly kind: "fish"; readonly target: number }
  | { readonly kind: "contracts"; readonly target: number }
  | { readonly kind: "reach-place"; readonly place: QuestPlaceId; readonly target: 1 }
  | { readonly kind: "chop"; readonly target: number }
  | { readonly kind: "mine"; readonly target: number }
  | { readonly kind: "forage"; readonly target: number };

export function objectiveAdvance(objective: FarmObjective, event: FarmEvent): number {
  switch (objective.kind) {
    case "harvest-any-crop":
      return event.kind === "harvested" && isStackAcresCrop(event.stock) ? event.count : 0;
    case "collect-livestock":
      return event.kind === "harvested" && isLivestock(event.stock) ? event.count : 0;
    case "water":
      return event.kind === "watered" ? event.count : 0;
    case "feed":
      return event.kind === "fed" ? event.count : 0;
    case "process":
      return event.kind === "processed" && event.recipe === objective.recipe ? event.count : 0;
    case "fish":
      return event.kind === "fish-caught" ? 1 : 0;
    case "contracts":
      return event.kind === "contract-fulfilled" ? 1 : 0;
    case "reach-place":
      return event.kind === "place-reached" && event.placeId === objective.place ? 1 : 0;
    case "chop":
      return event.kind === "wood-chopped" ? event.count : 0;
    case "mine":
      return event.kind === "stone-mined" ? event.count : 0;
    case "forage":
      return event.kind === "forage-picked" ? event.count : 0;
  }
}

export function objectiveLabel(objective: FarmObjective): string {
  switch (objective.kind) {
    case "harvest-any-crop":
      return `Harvest ${objective.target} crops`;
    case "collect-livestock":
      return `Collect from your animals ${objective.target} times`;
    case "water":
      return `Water ${objective.target} crops`;
    case "feed":
      return `Feed your animals ${objective.target} times`;
    case "process":
      return `Make ${machineItemLabel(objective.recipe, objective.target)} in the ${buildPlace(RECIPE_CATALOGUE[objective.recipe].machine)}`;
    case "fish":
      return `Catch ${objective.target} fish`;
    case "contracts":
      return objective.target === 1 ? "Fill an order for the town" : `Fill ${objective.target} orders for the town`;
    case "reach-place":
      return QUEST_PLACE_JOBS[objective.place];
    case "chop":
      return `Chop ${objective.target} Wood`;
    case "mine":
      return `Mine ${objective.target} Stone`;
    case "forage":
      return `Pick ${objective.target} berries once your energy is under ${ENERGY_REGEN_CAP}%`;
  }
}
