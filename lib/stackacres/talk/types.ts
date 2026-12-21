/**
 * Talking with the townsfolk: what a conversation knows about the farmer, and the buckets each person's lines
 * live in. Lines are written from Kayo's persona list (~/Documents/CharacterPersonalities list).
 */

import type { CommunitySupply, InstitutionId, SupplyInstitution } from "../institutions";
import type { MachineItemId } from "../machine-items";
import type { RevivalStages } from "../revival";

/** What is true when the farmer stops someone. Everything a line can react to. */
export interface TalkContext {
  /** Farm clock hour, 0 to 24. */
  hour: number;
  /** Farm day number. */
  day: number;
  rainy: boolean;
  revival: RevivalStages;
  /** The farmer's Fitness level, 0 to 10 (lib/stackacres/fitness.ts). */
  fitness: number;
  /** Deliveries made to the shelter and grocery through Supply Board orders. */
  community: CommunitySupply;
  /** What the farmer is carrying. */
  holding: Readonly<Partial<Record<MachineItemId, number>>>;
  /** Friendship points with this person (gifts). */
  points: number;
  giftedToday: boolean;
  /** How many kinds of giftable things he carries (any item can be given, whether or not they like it). */
  wanted: number;
  /** Conversations had with this person before this one. */
  talks: number;
  /** The farm day of the last conversation, or null before the first. */
  lastDay: number | null;
}

/** The part of a talk's context only the farm screen knows. The scene adds the clock and what they remember. */
export type TalkSituation = Omit<TalkContext, "hour" | "day" | "talks" | "lastDay">;

/** A condition on the moment. */
export type When = (c: TalkContext) => boolean;

/**
 * One thing someone can say. A plain string can always be said. An object can wait for a condition (`when`) or
 * for the farmer to have come back enough times (`minTalks`), so people open up slowly.
 */
export type Line = string | { readonly say: string; readonly when?: When; readonly minTalks?: number };

/** What the farmer can bring up. */
export type Topic = "general" | "needs" | "town" | "story" | "gift" | "bye";

export interface Persona {
  /** Their own wording for the farmer's replies, where the plain wording doesn't fit them. */
  asks?: Partial<Record<Topic, string>>;
  hello: {
    /** The very first time they meet the farmer. */
    first: readonly Line[];
    /** Most days. */
    regular: readonly Line[];
    /** Back again the same day. */
    again: readonly Line[];
    /** The farmer hasn't been by for a few days. */
    away: readonly Line[];
  };
  /** Everyday talk: how they are, their interests, the people they know. */
  general: readonly Line[];
  /** What they need from the farmer. Most wait on what he carries or how far the town has come. */
  needs: readonly Line[];
  /** Who they are. Deeper lines wait until the farmer has come back a few times. */
  story: readonly Line[];
  /** When the farmer says he has brought them something. */
  gift: readonly Line[];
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
export const delivered =
  (to: SupplyInstitution, atLeast: number): When =>
  (c) =>
    c.community[to] >= atLeast;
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
export const rainy: When = (c) => c.rainy;
export const morning: When = (c) => c.hour < 11;
export const evening: When = (c) => c.hour >= 17.5;
