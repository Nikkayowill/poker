/**
 * Every line every traveler says, keyed by node id, and which node a tap opens. A node never names an item, a Gold
 * amount or a counter; the server decides those.
 */

import { STORY_ITEM_CATALOGUE, type StoryItemId } from "./items";
import { TRAVELER_QUESTS, questSegments, type StoryQuest } from "./quests";
import type { TravelerStoryView } from "./state";
import { TRAVELER_CATALOGUE, TRAVELER_IDS, type PortraitExpression, type TravelerId } from "./travelers";

export type StoryIntent =
  | { readonly action: "story-meet"; readonly traveler: TravelerId }
  | { readonly action: "story-turn-in"; readonly traveler: TravelerId; readonly reward?: StoryItemId };

export interface StoryChoice {
  readonly label: string;
  readonly commits: boolean;
  readonly reward?: StoryItemId;
}

export interface StoryDialogueNode {
  readonly id: string;
  readonly speakerName: string;
  readonly dialogueText: string;
  readonly vibratePattern: readonly number[];
  readonly choices: readonly StoryChoice[];
  readonly onComplete: StoryIntent | null;
}

export function portraitExpression(node: Pick<StoryDialogueNode, "id">): PortraitExpression {
  if (node.id.endsWith(".hello") || node.id.endsWith(".done")) return "happy";
  if (node.id.endsWith(".progress") || node.id.endsWith(".locked")) return "thinking";
  return "neutral";
}

export const HAPTIC_TICK: readonly number[] = [10];
export const HAPTIC_DOUBLE: readonly number[] = [10, 30, 10];
export const HAPTIC_FANFARE: readonly number[] = [20, 40, 20, 40, 40];

export function questProgressNodeId(quest: StoryQuest, segmentIndex: number): string {
  return questSegments(quest) === null ? `${quest.id}.progress` : `${quest.id}.s${segmentIndex}.progress`;
}

interface QuestBeats {
  readonly progress?: string;
  readonly segments?: readonly string[];
  readonly done: string;
  readonly blocked?: string;
}

interface TravelerScript {
  readonly locked: string;
  readonly hello: string;
  readonly quests: readonly QuestBeats[];
  readonly home: string;
}

const SCRIPTS: Readonly<Record<TravelerId, TravelerScript>> = {
  ivy: {
    locked: "Not yet! My nursery grid's not initialised and neither is your farm.",
    hello:
      "Ivy. I programmed a nursery where every seed was a tidy square and every plant was a lookup table. Ray's crops don't follow ANY table. I need to see how they really grow.",
    quests: [
      {
        progress: "Bring in twelve crops. Any kind. I just want to see an outcome I didn't write.",
        done: "That's not in my table. That's not in ANY table. This is the best day of my career.",
      },
      {
        progress: "Now water twenty of them. I'm building a new table from scratch and I need the data.",
        done: "Table's done and it's beautiful and it's wrong in six places. Take these seeds. Perfect squares. Don't ask me how.",
      },
    ],
    home: "I'm going home to delete my old nursery. Everything in it was too tidy.",
  },
};

const CLOSE_ONLY = (label: string): readonly StoryChoice[] => [{ label, commits: false }];

function buildNodes(): ReadonlyMap<string, StoryDialogueNode> {
  const nodes = new Map<string, StoryDialogueNode>();
  for (const id of TRAVELER_IDS) {
    const script = SCRIPTS[id];
    const quests = TRAVELER_QUESTS[id];
    if (script.quests.length !== quests.length) {
      throw new Error(`${id}: ${script.quests.length} scripted quests for ${quests.length} defined`);
    }
    const speakerName = TRAVELER_CATALOGUE[id].name;
    const put = (node: StoryDialogueNode) => nodes.set(node.id, node);

    put({
      id: `${id}.locked`,
      speakerName,
      dialogueText: script.locked,
      vibratePattern: HAPTIC_TICK,
      choices: CLOSE_ONLY("Leave them be"),
      onComplete: null,
    });
    put({
      id: `${id}.hello`,
      speakerName,
      dialogueText: script.hello,
      vibratePattern: HAPTIC_DOUBLE,
      choices: [
        { label: "I'll help", commits: true },
        { label: "Not now", commits: false },
      ],
      onComplete: { action: "story-meet", traveler: id },
    });
    quests.forEach((quest, i) => {
      const beats = script.quests[i];
      const gated = quest.requires !== undefined;
      if (gated !== (beats.blocked !== undefined)) {
        throw new Error(`${quest.id}: ${gated ? "needs" : "must not have"} a scripted "blocked" beat`);
      }
      if (beats.blocked !== undefined) {
        put({
          id: `${quest.id}.blocked`,
          speakerName,
          dialogueText: beats.blocked,
          vibratePattern: HAPTIC_TICK,
          choices: CLOSE_ONLY("Understood"),
          onComplete: null,
        });
      }
      const segments = questSegments(quest);
      if (segments === null) {
        if (beats.progress === undefined) {
          throw new Error(`${quest.id}: flat quest needs a "progress" beat, not "segments"`);
        }
        put({
          id: questProgressNodeId(quest, 0),
          speakerName,
          dialogueText: beats.progress,
          vibratePattern: HAPTIC_TICK,
          choices: CLOSE_ONLY("On it"),
          onComplete: null,
        });
      } else {
        if (beats.segments === undefined || beats.segments.length !== segments.length) {
          throw new Error(`${quest.id}: ${segments.length} segments need that many scripted "segments" beats`);
        }
        segments.forEach((_segment, segmentIndex) => {
          put({
            id: questProgressNodeId(quest, segmentIndex),
            speakerName,
            dialogueText: (beats.segments as readonly string[])[segmentIndex],
            vibratePattern: HAPTIC_TICK,
            choices: CLOSE_ONLY("On it"),
            onComplete: null,
          });
        });
      }
      const rewardChoices = quest.rewards ?? [];
      put({
        id: `${quest.id}.done`,
        speakerName,
        dialogueText: beats.done,
        vibratePattern: i === quests.length - 1 ? HAPTIC_FANFARE : HAPTIC_DOUBLE,
        choices:
          rewardChoices.length >= 2
            ? [
                ...rewardChoices.map((reward) => ({
                  label: `${quest.turnInLabel} -- take the ${STORY_ITEM_CATALOGUE[reward].label}`,
                  commits: true,
                  reward,
                })),
                { label: "Not yet", commits: false },
              ]
            : [
                { label: quest.turnInLabel, commits: true },
                { label: "Not yet", commits: false },
              ],
        onComplete: { action: "story-turn-in", traveler: id },
      });
    });
    put({
      id: `${id}.home`,
      speakerName,
      dialogueText: script.home,
      vibratePattern: HAPTIC_TICK,
      choices: CLOSE_ONLY("Take care"),
      onComplete: null,
    });
  }
  return nodes;
}

export const STORY_DIALOGUE: ReadonlyMap<string, StoryDialogueNode> = buildNodes();

export function storyNode(id: string): StoryDialogueNode {
  const node = STORY_DIALOGUE.get(id);
  if (node === undefined) throw new Error(`no story dialogue node: ${id}`);
  return node;
}

export function dialogueNodeFor(id: TravelerId, traveler: TravelerStoryView): StoryDialogueNode {
  if (!traveler.unlocked) return storyNode(`${id}.locked`);
  if (!traveler.met) return storyNode(`${id}.hello`);
  if (traveler.done || traveler.quest === null) {
    return storyNode(`${id}.home`);
  }
  const quest = TRAVELER_QUESTS[id][traveler.quest.index];
  if (traveler.questBlocked) return storyNode(`${quest.id}.blocked`);
  if (traveler.ready) return storyNode(`${quest.id}.done`);
  return storyNode(questProgressNodeId(quest, traveler.quest.segmentIndex ?? 0));
}
