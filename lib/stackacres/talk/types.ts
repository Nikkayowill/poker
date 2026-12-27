/**
 * Talking with the townsfolk: what a conversation knows about the farmer, and the buckets each person's lines live
 * in.
 */

import type { CommunitySupply, InstitutionId, SupplyInstitution } from "../institutions";
import type { MachineItemId } from "../machine-items";
import type { RevivalStages } from "../revival";

export interface TalkContext {
  hour: number;
  day: number;
  rainy: boolean;
  revival: RevivalStages;
  fitness: number;
  community: CommunitySupply;
  holding: Readonly<Partial<Record<MachineItemId, number>>>;
  points: number;
  giftedToday: boolean;
  wanted: number;
  talks: number;
  lastDay: number | null;
}

export type TalkSituation = Omit<TalkContext, "hour" | "day" | "talks" | "lastDay">;

export type When = (c: TalkContext) => boolean;

export type Line = string | { readonly say: string; readonly when?: When; readonly minTalks?: number };

export type Topic = "general" | "needs" | "town" | "story" | "gift" | "bye";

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
