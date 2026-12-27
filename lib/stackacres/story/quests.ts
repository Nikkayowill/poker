/** Each traveler's line: an ordered list of quests, each a short list of objectives. */

import { STACKACRES_CATALOGUE, isLivestock, isStackAcresCrop, type StackAcresCrop } from "../catalogue";
import { STACKACRES_TOOL_TIERS, STACKACRES_TOOL_TIER_DEFS, type StackAcresToolTier } from "../equipment";
import type { NpcId } from "../friendship";
import { machineItemLabel, type MachineItemId } from "../machine-items";
import type { RecipeId } from "../recipes";
import type { StoryEvent } from "./events";
import type { StoryItemId } from "./items";
import { QUEST_PLACES, type QuestPlaceId } from "./places";
import type { TravelerId } from "./travelers";

export type StoryObjective =
  | { readonly kind: "harvest"; readonly crops: readonly StackAcresCrop[]; readonly target: number }
  | { readonly kind: "harvest-any-crop"; readonly target: number }
  | { readonly kind: "collect-livestock"; readonly target: number }
  | { readonly kind: "water"; readonly target: number }
  | { readonly kind: "feed"; readonly target: number }
  | { readonly kind: "care"; readonly target: number }
  | { readonly kind: "buy-feed"; readonly target: number }
  | { readonly kind: "process"; readonly recipe: RecipeId; readonly target: number }
  | { readonly kind: "fish"; readonly target: number }
  | { readonly kind: "secret-zones"; readonly target: number }
  | { readonly kind: "clear-sector"; readonly target: number }
  | { readonly kind: "soil"; readonly target: number }
  | { readonly kind: "contracts"; readonly target: number }
  | { readonly kind: "deliver"; readonly item: MachineItemId; readonly target: number }
  | { readonly kind: "hold-tool"; readonly tool: StackAcresToolTier; readonly target: 1 }
  | { readonly kind: "reach-place"; readonly place: QuestPlaceId; readonly target: 1 }
  | { readonly kind: "chop"; readonly target: number }
  | { readonly kind: "mine"; readonly target: number }
  | { readonly kind: "forage"; readonly target: number };

export type StoryObjectiveKind = StoryObjective["kind"];

export const LIVE_OBJECTIVE_KINDS: readonly StoryObjectiveKind[] = [
  "deliver",
  "hold-tool",
  "clear-sector",
  "soil",
];

export function isCounterObjective(objective: StoryObjective): boolean {
  return !LIVE_OBJECTIVE_KINDS.includes(objective.kind);
}

export function objectiveAdvance(objective: StoryObjective, event: StoryEvent): number {
  switch (objective.kind) {
    case "harvest":
      return event.kind === "harvested" && objective.crops.includes(event.stock as StackAcresCrop) ? event.count : 0;
    case "harvest-any-crop":
      return event.kind === "harvested" && isStackAcresCrop(event.stock) ? event.count : 0;
    case "collect-livestock":
      return event.kind === "harvested" && isLivestock(event.stock) ? event.count : 0;
    case "water":
      return event.kind === "watered" ? event.count : 0;
    case "feed":
      return event.kind === "fed" ? event.count : 0;
    case "care":
      return event.kind === "cared" ? event.count : 0;
    case "buy-feed":
      return event.kind === "feed-bought" ? event.servings : 0;
    case "process":
      return event.kind === "processed" && event.recipe === objective.recipe ? event.count : 0;
    case "fish":
      return event.kind === "fish-caught" ? 1 : 0;
    case "secret-zones":
      return event.kind === "secret-zone-tapped" ? 1 : 0;
    case "clear-sector":
      return event.kind === "sector-cleared" ? 1 : 0;
    case "soil":
      return event.kind === "soil-placed" ? event.count : 0;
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
    case "deliver":
    case "hold-tool":
      return 0;
  }
}

export function toolMeets(held: StackAcresToolTier, wanted: StackAcresToolTier): boolean {
  return STACKACRES_TOOL_TIERS.indexOf(held) >= STACKACRES_TOOL_TIERS.indexOf(wanted);
}

function cropList(crops: readonly StackAcresCrop[]): string {
  const labels = crops.map((crop) => STACKACRES_CATALOGUE[crop].label.toLowerCase());
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(", ")} or ${labels[labels.length - 1]}`;
}

export function objectiveLabel(objective: StoryObjective): string {
  switch (objective.kind) {
    case "harvest":
      return `Harvest ${objective.target} ${cropList(objective.crops)}`;
    case "harvest-any-crop":
      return `Harvest ${objective.target} crops`;
    case "collect-livestock":
      return `Collect from your animals ${objective.target} times`;
    case "water":
      return `Water ${objective.target} crops`;
    case "feed":
      return `Feed your animals ${objective.target} times`;
    case "care":
      return objective.target === 1
        ? "Spend time with one of your animals"
        : `Spend time with your animals ${objective.target} times`;
    case "buy-feed":
      return `Buy ${objective.target} servings of feed`;
    case "process":
      return `Make ${machineItemLabel(objective.recipe, objective.target)} in the Workshop`;
    case "fish":
      return `Catch ${objective.target} fish`;
    case "secret-zones":
      return `Find ${objective.target} hidden spots on the farm`;
    case "clear-sector":
      return objective.target === 1 ? "Clear a district of wild growth" : `Clear ${objective.target} districts of wild growth`;
    case "soil":
      return `Lay ${objective.target} soil beds`;
    case "contracts":
      return objective.target === 1 ? "Fill an order for the town" : `Fill ${objective.target} orders for the town`;
    case "deliver":
      return `Bring ${machineItemLabel(objective.item, objective.target)}`;
    case "hold-tool":
      return `Own the ${STACKACRES_TOOL_TIER_DEFS[objective.tool].label}`;
    case "reach-place":
      return `Go to ${QUEST_PLACE_LABEL[objective.place]}`;
    case "chop":
      return `Chop ${objective.target} Wood`;
    case "mine":
      return `Mine ${objective.target} Stone`;
    case "forage":
      return `Pick ${objective.target} berries from the bushes`;
  }
}

const QUEST_PLACE_LABEL: Readonly<Record<QuestPlaceId, string>> = Object.fromEntries(
  QUEST_PLACES.map((place) => [place.id, place.label]),
) as Record<QuestPlaceId, string>;

export interface StoryQuestSegment {
  readonly id: string;
  readonly objectives: readonly StoryObjective[];
}

export type QuestRequirement =
  | { readonly kind: "friendship"; readonly npc: NpcId; readonly points: number }
  | { readonly kind: "traveler-done"; readonly traveler: TravelerId };

export interface StoryQuest {
  readonly id: string;
  readonly title: string;
  readonly objectives?: readonly StoryObjective[];
  readonly segments?: readonly StoryQuestSegment[];
  readonly turnInLabel: string;
  readonly rewards?: readonly StoryItemId[];
  readonly seeds?: { readonly crop: StackAcresCrop; readonly quantity: number };
  readonly requires?: readonly QuestRequirement[];
}

export function questSegments(quest: StoryQuest): readonly StoryQuestSegment[] | null {
  return quest.segments ?? null;
}

export function segmentObjectives(quest: StoryQuest, segmentIndex: number): readonly StoryObjective[] {
  const segments = quest.segments;
  if (segments === undefined) return segmentIndex === 0 ? (quest.objectives ?? []) : [];
  return segments[segmentIndex]?.objectives ?? [];
}

export function questFlatObjectives(quest: StoryQuest): readonly StoryObjective[] {
  const segments = quest.segments;
  return segments === undefined ? (quest.objectives ?? []) : segments.flatMap((segment) => segment.objectives);
}

export const TRAVELER_QUESTS: Readonly<Record<TravelerId, readonly StoryQuest[]>> = {
  ivy: [
    {
      id: "ivy.q1",
      title: "Real Roots",
      objectives: [{ kind: "harvest-any-crop", target: 12 }],
      turnInLabel: "Show her the harvest",
    },
    {
      id: "ivy.q2",
      title: "Field Data",
      objectives: [{ kind: "water", target: 20 }],
      turnInLabel: "Show her the beds",
    },
  ],
};

export const ALL_STORY_QUESTS: readonly StoryQuest[] = Object.values(TRAVELER_QUESTS).flat();
