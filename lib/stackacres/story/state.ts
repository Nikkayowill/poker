/**
 * Story progress: what is stored, how an event or a turn-in moves it, and the view the client renders. A turn-in
 * never credits Gold or grants a machine item.
 */

import type { StackAcresToolTier } from "../equipment";
import type { NpcId } from "../friendship";
import type { StackAcresInventory } from "../inventory";
import type { StackAcresShopProgress } from "../shop-locks";
import type { StoryEvent } from "./events";
import type { StoryItemId } from "./items";
import {
  TRAVELER_QUESTS,
  isCounterObjective,
  objectiveAdvance,
  objectiveLabel,
  questFlatObjectives,
  questSegments,
  segmentObjectives,
  toolMeets,
  type QuestRequirement,
  type StoryObjective,
  type StoryQuest,
} from "./quests";
import { TRAVELER_CATALOGUE, TRAVELER_IDS, type TravelerId } from "./travelers";
import { storyLevel, storyUnlockHint, storyUnlockMet } from "./unlocks";

export interface StoredTravelerStory {
  readonly met: boolean;
  readonly questIndex: number;
  readonly counts: readonly number[];
}

export interface StoredStory {
  readonly travelers: Readonly<Record<TravelerId, StoredTravelerStory>>;
  readonly items: readonly StoryItemId[];
}

const NEVER_MET: StoredTravelerStory = { met: false, questIndex: 0, counts: [] };

export function freshStory(): StoredStory {
  const travelers = {} as Record<TravelerId, StoredTravelerStory>;
  for (const id of TRAVELER_IDS) travelers[id] = NEVER_MET;
  return { travelers, items: [] };
}

export function isTravelerDone(entry: StoredTravelerStory, id: TravelerId): boolean {
  return entry.met && entry.questIndex >= TRAVELER_QUESTS[id].length;
}

export function activeQuest(entry: StoredTravelerStory, id: TravelerId): StoryQuest | null {
  if (!entry.met || isTravelerDone(entry, id)) return null;
  return TRAVELER_QUESTS[id][entry.questIndex];
}

function travelersHome(story: StoredStory): ReadonlySet<TravelerId> {
  return new Set(TRAVELER_IDS.filter((id) => isTravelerDone(story.travelers[id], id)));
}

function withTraveler(story: StoredStory, id: TravelerId, entry: StoredTravelerStory): StoredStory {
  return { ...story, travelers: { ...story.travelers, [id]: entry } };
}

export type MeetOutcome = "met" | "already-met" | "locked";

export interface MeetResult {
  story: StoredStory;
  outcome: MeetOutcome;
}

export function meetTraveler(story: StoredStory, id: TravelerId, progress: StackAcresShopProgress): MeetResult {
  const entry = story.travelers[id];
  if (entry.met) return { story, outcome: "already-met" };
  const unlock = TRAVELER_CATALOGUE[id].unlock;
  if (!storyUnlockMet(unlock, progress)) {
    return { story, outcome: "locked" };
  }
  const first = TRAVELER_QUESTS[id][0];
  const fresh = questFlatObjectives(first).map(() => 0);
  const counts = entry.counts.length === fresh.length ? entry.counts : fresh;
  return {
    story: withTraveler(story, id, { met: true, questIndex: 0, counts }),
    outcome: "met",
  };
}

function countingQuest(entry: StoredTravelerStory, id: TravelerId): StoryQuest | null {
  if (!entry.met && TRAVELER_CATALOGUE[id].unlock.kind === "always") return TRAVELER_QUESTS[id][0];
  return activeQuest(entry, id);
}

function advanceCounts(quest: StoryQuest, counts: readonly number[], event: StoryEvent): readonly number[] {
  let changed = false;
  const next = questFlatObjectives(quest).map((objective, i) => {
    if (!isCounterObjective(objective)) return counts[i];
    const step = objectiveAdvance(objective, event);
    if (step === 0) return counts[i];
    const value = Math.min(objective.target, counts[i] + step);
    if (value !== counts[i]) changed = true;
    return value;
  });
  return changed ? next : counts;
}

export function applyStoryEvent(story: StoredStory, event: StoryEvent): StoredStory {
  let travelers: Record<TravelerId, StoredTravelerStory> | null = null;
  for (const id of TRAVELER_IDS) {
    const entry = story.travelers[id];
    const quest = countingQuest(entry, id);
    if (quest === null) continue;
    const base = entry.counts.length > 0 ? entry.counts : questFlatObjectives(quest).map(() => 0);
    const counts = advanceCounts(quest, base, event);
    if (counts === base) continue;
    if (travelers === null) travelers = { ...story.travelers };
    travelers[id] = { ...entry, counts };
  }
  return travelers === null ? story : { ...story, travelers };
}

export interface StoryFacts {
  readonly tool: StackAcresToolTier;
  readonly sectorsCleared: number;
  readonly soilBeds: number;
}

export function objectiveHave(
  objective: StoryObjective,
  count: number,
  inventory: StackAcresInventory,
  facts: StoryFacts,
): number {
  switch (objective.kind) {
    case "deliver":
      return inventory[objective.item] ?? 0;
    case "hold-tool":
      return toolMeets(facts.tool, objective.tool) ? 1 : 0;
    case "clear-sector":
      return facts.sectorsCleared;
    case "soil":
      return facts.soilBeds;
    default:
      return count;
  }
}

export function questReady(
  quest: StoryQuest,
  counts: readonly number[],
  inventory: StackAcresInventory,
  facts: StoryFacts,
): boolean {
  return questFlatObjectives(quest).every(
    (objective, i) => objectiveHave(objective, counts[i], inventory, facts) >= objective.target,
  );
}

export function currentSegmentIndex(
  quest: StoryQuest,
  counts: readonly number[],
  inventory: StackAcresInventory,
  facts: StoryFacts,
): number {
  const segments = quest.segments ?? [];
  let offset = 0;
  for (let i = 0; i < segments.length; i += 1) {
    const objectives = segments[i].objectives;
    const done = objectives.every(
      (objective, j) => objectiveHave(objective, counts[offset + j], inventory, facts) >= objective.target,
    );
    if (!done) return i;
    offset += objectives.length;
  }
  return segments.length;
}

function segmentOffset(quest: StoryQuest, segmentIndex: number): number {
  const segments = quest.segments;
  if (segments === undefined) return 0;
  let offset = 0;
  for (let i = 0; i < segmentIndex; i += 1) offset += segments[i].objectives.length;
  return offset;
}

export function questRequirementMet(
  quest: StoryQuest,
  friendshipPoints: Readonly<Partial<Record<NpcId, number>>>,
  travelersHome: ReadonlySet<TravelerId>,
): boolean {
  if (!quest.requires) return true;
  const met = (req: QuestRequirement): boolean =>
    req.kind === "friendship" ? (friendshipPoints[req.npc] ?? 0) >= req.points : travelersHome.has(req.traveler);
  return quest.requires.every(met);
}

export type TurnInOutcome =
  | "advanced"
  | "completed"
  | "not-ready"
  | "not-met"
  | "already-done"
  | "reward-required"
  | "quest-locked";

export interface TurnInResult {
  story: StoredStory;
  inventory: StackAcresInventory;
  outcome: TurnInOutcome;
  granted: readonly StoryItemId[];
  quest: StoryQuest | null;
}

function addItem(items: readonly StoryItemId[], item: StoryItemId): readonly StoryItemId[] {
  return items.includes(item) ? items : [...items, item];
}

/** Refuses before touching anything, so a refused turn-in never costs an item. */
export function applyTurnIn(
  story: StoredStory,
  id: TravelerId,
  inventory: StackAcresInventory,
  facts: StoryFacts,
  chosenReward: StoryItemId | null = null,
  friendshipPoints: Readonly<Partial<Record<NpcId, number>>> = {},
): TurnInResult {
  const entry = story.travelers[id];
  const refused = (outcome: TurnInOutcome): TurnInResult => ({ story, inventory, outcome, granted: [], quest: null });
  if (!entry.met) return refused("not-met");
  if (isTravelerDone(entry, id)) return refused("already-done");
  const quest = TRAVELER_QUESTS[id][entry.questIndex];
  if (!questRequirementMet(quest, friendshipPoints, travelersHome(story))) return refused("quest-locked");
  if (!questReady(quest, entry.counts, inventory, facts)) return refused("not-ready");
  const rewardChoices = quest.rewards ?? [];
  if (rewardChoices.length >= 2 && (chosenReward === null || !rewardChoices.includes(chosenReward))) {
    return refused("reward-required");
  }
  const questGrant: StoryItemId | null = rewardChoices.length === 0 ? null : rewardChoices.length === 1 ? rewardChoices[0] : chosenReward;

  const debited: StackAcresInventory = { ...inventory };
  for (const objective of questFlatObjectives(quest)) {
    if (objective.kind !== "deliver") continue;
    debited[objective.item] = (inventory[objective.item] ?? 0) - objective.target;
  }

  let items = story.items;
  const granted: StoryItemId[] = [];
  if (questGrant !== null) {
    if (!items.includes(questGrant)) granted.push(questGrant);
    items = addItem(items, questGrant);
  }

  const questIndex = entry.questIndex + 1;
  const line = TRAVELER_QUESTS[id];
  if (questIndex < line.length) {
    const nextQuest = line[questIndex];
    return {
      story: { ...withTraveler(story, id, { met: true, questIndex, counts: questFlatObjectives(nextQuest).map(() => 0) }), items },
      inventory: debited,
      outcome: "advanced",
      granted,
      quest,
    };
  }

  const keepsake = TRAVELER_CATALOGUE[id].reward;
  if (!items.includes(keepsake)) granted.push(keepsake);
  items = addItem(items, keepsake);
  return {
    story: { ...withTraveler(story, id, { met: true, questIndex, counts: [] }), items },
    inventory: debited,
    outcome: "completed",
    granted,
    quest,
  };
}

export interface StoryObjectiveView {
  readonly label: string;
  readonly have: number;
  readonly need: number;
}

export interface StoryQuestView {
  readonly index: number;
  readonly total: number;
  readonly title: string;
  readonly objectives: readonly StoryObjectiveView[];
  readonly segmentIndex?: number;
  readonly segmentCount?: number;
}

export interface TravelerStoryView {
  readonly unlocked: boolean;
  readonly hint: string | null;
  readonly met: boolean;
  readonly done: boolean;
  readonly quest: StoryQuestView | null;
  readonly ready: boolean;
  readonly questBlocked: boolean;
}

export interface StackAcresStoryView {
  readonly level: number;
  readonly travelers: Readonly<Record<TravelerId, TravelerStoryView>>;
  readonly items: readonly StoryItemId[];
}

function questView(
  quest: StoryQuest,
  entry: StoredTravelerStory,
  total: number,
  inventory: StackAcresInventory,
  facts: StoryFacts,
): StoryQuestView {
  const segments = quest.segments;
  const segmentIndex = segments === undefined ? 0 : Math.min(currentSegmentIndex(quest, entry.counts, inventory, facts), segments.length - 1);
  const offset = segmentOffset(quest, segmentIndex);
  const objectives = segmentObjectives(quest, segmentIndex);
  return {
    index: entry.questIndex,
    total,
    title: quest.title,
    objectives: objectives.map((objective, i) => ({
      label: objectiveLabel(objective),
      have: objectiveHave(objective, entry.counts[offset + i], inventory, facts),
      need: objective.target,
    })),
    ...(segments === undefined ? {} : { segmentIndex, segmentCount: segments.length }),
  };
}

export function storyView(
  story: StoredStory,
  progress: StackAcresShopProgress,
  inventory: StackAcresInventory,
  facts: StoryFacts,
  friendshipPoints: Readonly<Partial<Record<NpcId, number>>> = {},
): StackAcresStoryView {
  const home = travelersHome(story);
  const travelers = {} as Record<TravelerId, TravelerStoryView>;
  for (const id of TRAVELER_IDS) {
    const entry = story.travelers[id];
    const unlock = TRAVELER_CATALOGUE[id].unlock;
    const quest = activeQuest(entry, id);
    travelers[id] = {
      unlocked: storyUnlockMet(unlock, progress),
      hint: storyUnlockHint(unlock, progress),
      met: entry.met,
      done: isTravelerDone(entry, id),
      quest: quest === null ? null : questView(quest, entry, TRAVELER_QUESTS[id].length, inventory, facts),
      ready: quest !== null && questReady(quest, entry.counts, inventory, facts),
      questBlocked: quest !== null && !questRequirementMet(quest, friendshipPoints, home),
    };
  }
  return {
    level: storyLevel(progress),
    travelers,
    items: story.items,
  };
}

export function applyEventToView(view: StackAcresStoryView, event: StoryEvent): StackAcresStoryView {
  let travelers: Record<TravelerId, TravelerStoryView> | null = null;
  for (const id of TRAVELER_IDS) {
    const traveler = view.travelers[id];
    if (traveler.quest === null) continue;
    const quest = TRAVELER_QUESTS[id][traveler.quest.index];
    const segmentIndex = traveler.quest.segmentIndex ?? 0;
    const defs = segmentObjectives(quest, segmentIndex);
    let changed = false;
    const objectives = traveler.quest.objectives.map((objective, i) => {
      const def = defs[i];
      if (def === undefined || !isCounterObjective(def)) return objective;
      const step = objectiveAdvance(def, event);
      if (step === 0) return objective;
      const have = Math.min(objective.need, objective.have + step);
      if (have === objective.have) return objective;
      changed = true;
      return { ...objective, have };
    });
    if (!changed) continue;
    const segments = questSegments(quest);
    const segmentDone = objectives.every((objective) => objective.have >= objective.need);
    if (travelers === null) travelers = { ...view.travelers };
    if (segmentDone && segments !== null && segmentIndex + 1 < segments.length) {
      const nextIndex = segmentIndex + 1;
      travelers[id] = {
        ...traveler,
        quest: {
          ...traveler.quest,
          segmentIndex: nextIndex,
          objectives: segments[nextIndex].objectives.map((objective) => ({
            label: objectiveLabel(objective),
            have: 0,
            need: objective.target,
          })),
        },
        ready: false,
      };
      continue;
    }
    travelers[id] = {
      ...traveler,
      quest: { ...traveler.quest, objectives },
      ready: segmentDone,
    };
  }
  return travelers === null ? view : { ...view, travelers };
}
