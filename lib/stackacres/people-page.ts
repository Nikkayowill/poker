/** The People page of the farm menu: where the farmer stands with everyone who takes gifts, read from the save. */

import { closenessOf, type Closeness } from "./closeness";
import { displayName } from "./display-names";
import { FRIENDSHIP_NPCS, type NpcId, type StackAcresFriendshipView } from "./friendship";
import { machineItemLabel } from "./machine-items";
import { chapterReady, STORY_CHAPTERS } from "./story-chapters";

/** What they do and where they are mostly found, so the farmer knows where to walk. */
const ABOUT: Readonly<Record<NpcId, string>> = {
  ray: "Farmer · the Homestead",
  ivy: "Farmhand · the Homestead",
  pierre: "Cook · the Homestead",
  ada: "Stays at the shelter · the hall",
  bruno: "Walks the town · the bakery and bridge",
  dev: "Old soldier and farmer · the allotments",
  elsie: "Baker · the churchyard and well",
  gemma: "Tailor · the stalls",
  jonah: "Fisherman · the quay",
  kiko: "Trainer · the green",
  rhea: "Beat officer · the bridge and stalls",
  vince: "Firefighter · the inn road",
  yusuf: "Medic and cook · the stalls",
  luis: "Gardener · the allotments",
  pablo: "Regular at the inn · the tailor's",
  quinn: "Runs the Market · the notice board",
  maya: "Town baker · the bakery",
  uma: "Church caretaker · the churchyard",
};

const STANDING = ["Getting to know you", "Friend", "Good friend", "Closest of friends", "Family"] as const;
const STEPS = [0, 9, 24, 45, 75] as const;

export interface PersonRow {
  id: NpcId;
  name: string;
  about: string;
  closeness: Closeness;
  standing: (typeof STANDING)[number];
  points: number;
  /** Points still wanted for the next step, or null at the last. */
  toNext: number | null;
  /** How far through the present step, from 0 to 1. Full at the last. */
  fill: number;
  /** Chapters of their own story told, out of how many there are, and whether the next is waiting to be heard. */
  story: { told: number; of: number; waiting: boolean } | null;
  giftedToday: boolean;
  /** The last thing given that they loved, as "the cake". */
  loved: string | null;
}

export function peoplePage(friendship: Readonly<Record<NpcId, StackAcresFriendshipView>>): PersonRow[] {
  return FRIENDSHIP_NPCS.map((id): PersonRow => {
    const view = friendship[id];
    const closeness = closenessOf(view.points);
    const next = STEPS[closeness + 1];
    const chapters = STORY_CHAPTERS[id];
    return {
      id,
      name: displayName(id),
      about: ABOUT[id],
      closeness,
      standing: STANDING[closeness],
      points: view.points,
      toNext: next === undefined ? null : next - view.points,
      fill: next === undefined ? 1 : (view.points - STEPS[closeness]) / (next - STEPS[closeness]),
      story: chapters && view.storyChapter !== null ? { told: Math.min(view.storyChapter, chapters.length), of: chapters.length, waiting: chapterReady(id, view) !== null } : null,
      giftedToday: view.giftedToday,
      loved: view.lovedGift ? `the ${machineItemLabel(view.lovedGift.item, 1).replace(/^1 /, "").toLowerCase()}` : null,
    };
  }).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}
