/**
 * The People page of the farm menu: where the farmer stands with everyone who takes gifts, read from the save, and the
 * neighbours who don't, read from what they remember of talking.
 */

import { closenessOf, type Closeness } from "./closeness";
import { displayName } from "./display-names";
import { FRIENDSHIP_NPCS, type NpcId, type StackAcresFriendshipView } from "./friendship";
import { machineItemLabel } from "./machine-items";
import { chapterReady, STORY_CHAPTERS } from "./story-chapters";
import { matterDue } from "./talk/matter";
import { FRESH_MEMORY, type TalkRecord } from "./talk/memory";
import { PEOPLE } from "./talk/people";

/** What they do and where they are mostly found, so the farmer knows where to walk. */
const ABOUT: Readonly<Record<NpcId, string>> = {
  ray: "Former bricklayer · the Homestead",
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

export function peoplePage(friendship: Readonly<Record<NpcId, StackAcresFriendshipView>>, rayRetired = false): PersonRow[] {
  return FRIENDSHIP_NPCS.map((id): PersonRow => {
    const view = friendship[id];
    const closeness = closenessOf(view.points);
    const next = STEPS[closeness + 1];
    const chapters = STORY_CHAPTERS[id];
    return {
      id,
      name: displayName(id),
      about: id === "ray" && rayRetired ? "Retired bricklayer · Town Square" : ABOUT[id],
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

const NEIGHBOURS: Readonly<Record<string, string>> = {
  cora: "Seed seller · the stalls",
  felix: "Runs everybody's errands · the square",
  gus: "Grain buyer · the quay",
  hank: "Livestock dealer · the stalls",
  hugo: "Old miller · the green",
  iris: "Keeps the General Store",
  lena: "First in line for bread · the bakery",
  mabel: "Forty years a customer · the stalls",
  ned: "Mends things · the tailor's",
  olive: "Bakes the loaves · the bakery",
  priya: "Always planning a supper · the stalls",
  sam: "Innkeeper · the inn",
  tilly: "Miller · the mill",
  tomas: "Likes it quiet · the inn road",
  winnie: "Tends the old stones · the churchyard",
};

export interface NeighbourRow {
  id: string;
  name: string;
  about: string;
  /** Days on which they have talked. Always at least one: nobody is listed before they have been met. */
  days: number;
  /** There is something going on in their life, and they would tell the farmer the next of it now. */
  waiting: boolean;
  /** The advice the farmer gave them, word for word. */
  advice: string | null;
}

export interface Neighbours {
  met: readonly NeighbourRow[];
  /** Names of those the farmer has yet to say hello to. */
  unmet: readonly string[];
}

/** The best known come first. */
export function neighboursPage(record: TalkRecord, day: number): Neighbours {
  const met: NeighbourRow[] = [];
  const unmet: string[] = [];
  for (const [id, about] of Object.entries(NEIGHBOURS)) {
    const memory = record[id] ?? FRESH_MEMORY;
    if (memory.talks === 0) {
      unmet.push(displayName(id));
      continue;
    }
    const { matter } = PEOPLE[id];
    const given = memory.matter.advice;
    met.push({
      id,
      name: displayName(id),
      about,
      days: memory.talks,
      waiting: matter !== undefined && matterDue(matter, memory, day) !== null,
      advice: matter && given !== null ? matter.advice[given].label : null,
    });
  }
  met.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
  return { met, unmet };
}
