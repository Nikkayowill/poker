/**
 * Talking with the townsfolk: what a conversation knows about the farmer, and the buckets each person's lines live
 * in.
 */

import type { Sold } from "./sold";
import type { CommunitySupply, InstitutionId, SupplyInstitution } from "../institutions";
import type { NpcId, RememberedGift } from "../friendship";
import type { GatheringId } from "../gatherings";
import type { SkillId } from "../skills";
import { MATTER_STEPS, type Matter, type MatterSoFar } from "./matter";
import type { AnimalKind, FarmKnown } from "./farm-known";
import type { MachineItemId } from "../machine-items";
import { REVIVAL_STAGES, type RepairedDaysAgo, type RevivalStages } from "../revival";

export type Business = "market" | "restaurant" | "bakery";

export interface TalkContext {
  hour: number;
  day: number;
  rainy: boolean;
  rayRetired?: boolean;
  revival: RevivalStages;
  repaired: RepairedDaysAgo;
  /** The animals, catches and skills the town has heard about. */
  farm: FarmKnown;
  /** The last thing the farmer sold in town, if they have sold anything since opening the game. */
  sold: Sold | null;
  /** Homes in town the farmer has bought, and how many people count the farmer a friend. */
  homes: number;
  friends: number;
  /** They have walked out to the farm, and are being talked to there. */
  visiting: boolean;
  /** The farmer has bought the home this person lives in. */
  landlord: boolean;
  fitness: number;
  community: CommunitySupply;
  holding: Readonly<Partial<Record<MachineItemId, number>>>;
  /** Businesses the farmer has bought. */
  owns: Readonly<Record<Business, boolean>>;
  points: number;
  giftedToday: boolean;
  wanted: number;
  loved: RememberedGift | null;
  firstGift: RememberedGift | null;
  /** The chapter of their own story they are ready to tell, counting from 1. */
  chapter: number | null;
  /** Chapters of anyone's story that have changed something in town. */
  stories: Readonly<Partial<Record<NpcId, number>>>;
  talks: number;
  lastDay: number | null;
  /** How far the small matter in this person's life has got. */
  matter: MatterSoFar;
  /** The same for everyone the farmer has heard from, by name. What one tells, the rest of the town talks about. */
  matters: Readonly<Record<string, { readonly matter: MatterSoFar }>>;
}

export type TalkSituation = Omit<TalkContext, "hour" | "day" | "talks" | "lastDay" | "matter" | "matters" | "visiting">;

export type When = (c: TalkContext) => boolean;

export type Line = string | { readonly say: string; readonly when?: When; readonly minTalks?: number };

interface SceneReply {
  readonly label: string;
  /** Said before the next beat, when the farmer picked this. */
  readonly answer?: string;
}

/** One chapter of somebody's own story. The last beat has no replies: it ends the scene. */
export interface Scene {
  /** What they greet the farmer with. */
  readonly opens: string;
  readonly ask: string;
  readonly beats: readonly { readonly say: string; readonly replies?: readonly [SceneReply] | readonly [SceneReply, SceneReply] }[];
}

/** What the farmer can pick: a topic, one of the answers in a scene, or a piece of advice. */
export type Reply = Topic | "scene" | "scene-second" | "advise" | "advise-second";

export type Topic = "general" | "needs" | "town" | "story" | "book" | "gift" | "bye";

export interface Persona {
  asks?: Partial<Record<Topic, string>>;
  hello: {
    first: readonly Line[];
    regular: readonly Line[];
    again: readonly Line[];
    away: readonly Line[];
  };
  general: readonly Line[];
  needs: readonly Line[];
  story: readonly Line[];
  /** Taking a wrapped-up something before seeing what it is. Only for those who take gifts, as is all below. */
  gift?: readonly Line[];
  /** Kept for someone who has earned their friendship. */
  friend?: {
    hello: readonly Line[];
    close: readonly Line[];
    /** For a friend who has been away for days. */
    home: readonly Line[];
    story: readonly Line[];
  };
  thanks?: { loved: readonly [string, string]; liked: readonly [string]; neutral: readonly [string]; already: string };
  /** Something going on in their life, for those with no story of friendship to tell. */
  matter?: Matter;
  /** For someone who has come by many times and can't be a friend: how they are greeted, also after a long absence. */
  known?: { hello: readonly Line[]; home: string };
  /** What they say at each of the town's gatherings. */
  gatherings?: Partial<Record<GatheringId, string>>;
  /** Keeps the town's book, and will read from it. */
  book?: boolean;
  /** For a friend who lives in town: what they call from the farm's gate, and what they say out there. */
  visit?: { call: string; hello: readonly Line[] };
  /** Said once in the week after the farmer pays for a repair. `{round}` is which one, such as "the first repairs". */
  repairs?: Partial<Record<InstitutionId, string>>;
  /** Said once about a real gift, `{gift}` being what it was: one they loved, and the first of all, a week on. */
  recalls?: { loved: string; first: string };
  bye: readonly Line[];
}

export const has =
  (...items: MachineItemId[]): When =>
  (c) =>
    items.some((item) => (c.holding[item] ?? 0) > 0);
export const stage =
  (institution: InstitutionId, atLeast: number): When =>
  (c) =>
    c.revival[institution] >= atLeast;
export const below =
  (institution: InstitutionId, stageBelow: number): When =>
  (c) =>
    c.revival[institution] < stageBelow;
function firstRepairStocked(c: TalkContext, to: SupplyInstitution): boolean {
  const { gate } = REVIVAL_STAGES[to][0];
  return gate.kind !== "deliveries" || c.community[to] >= gate.units;
}
/** Not repaired yet, and the Supply Board hasn't brought in enough goods to start. */
export const collecting =
  (to: SupplyInstitution): When =>
  (c) =>
    c.revival[to] < 1 && !firstRepairStocked(c, to);
/** Not repaired yet, but the goods are in, so only the cost is left. */
export const repairable =
  (to: SupplyInstitution): When =>
  (c) =>
    c.revival[to] < 1 && firstRepairStocked(c, to);
export const fitness =
  (atLeast: number): When =>
  (c) =>
    c.fitness >= atLeast;
export const not =
  (when: When): When =>
  (c) =>
    !when(c);
export const all =
  (...whens: When[]): When =>
  (c) =>
    whens.every((when) => when(c));
/** Goods the farmer has sent the town through the Supply Board. */
export const delivered =
  (units: number): When =>
  (c) =>
    c.community.shelter + c.community.grocery >= units;
export const owns =
  (business: Business): When =>
  (c) =>
    c.owns[business];
/** Someone's own story has got this far, and the town has had a night to change. */
export const heard =
  (npc: NpcId, chapter: number): When =>
  (c) =>
    (c.stories[npc] ?? 0) >= chapter;
/** Keeps at least this many of a kind of animal. */
export const keeps =
  (kind: AnimalKind, atLeast = 1): When =>
  (c) =>
    c.farm.animals[kind] >= atLeast;
export const hasCat: When = (c) => c.farm.cat;
export const hasDog: When = (c) => c.farm.dogs > 0;
export const hasRibbon: When = (c) => c.farm.ribbons > 0;
/** Has landed this many kinds of fish. */
export const landed =
  (kinds: number): When =>
  (c) =>
    c.farm.fishKinds >= kinds;
export const practised =
  (skill: SkillId, level: number): When =>
  (c) =>
    c.farm.level[skill] >= level;
/** The matter in their own life has been told this far. */
export const matterAt =
  (step: number): When =>
  (c) =>
    c.matter.told >= step;
/** It is over, and this is the advice they took. */
export const advised =
  (which: 0 | 1): When =>
  (c) =>
    c.matter.told >= MATTER_STEPS && c.matter.advice === which;
/** The farmer has heard this much of `name`'s matter from them, and `advice` is what was said if it matters which. */
export const news =
  (name: string, step: number, advice?: 0 | 1): When =>
  (c) => {
    const so = c.matters[name]?.matter;
    return so !== undefined && so.told >= step && (advice === undefined || so.advice === advice);
  };
export const landlord: When = (c) => c.landlord;
export const rainy: When = (c) => c.rainy;
export const morning: When = (c) => c.hour >= 5 && c.hour < 11;
export const evening: When = (c) => c.hour >= 17.5 && c.hour < 21.5;
export const late: When = (c) => c.hour >= 21.5 || c.hour < 5;
