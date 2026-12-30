/**
 * Talking with the townsfolk: what a conversation knows about the farmer, and the buckets each person's lines live
 * in.
 */

import type { CommunitySupply, InstitutionId, SupplyInstitution } from "../institutions";
import type { MachineItemId } from "../machine-items";
import { REVIVAL_STAGES, type RevivalStages } from "../revival";

export type Business = "market" | "restaurant" | "bakery";

export interface TalkContext {
  hour: number;
  day: number;
  rainy: boolean;
  revival: RevivalStages;
  fitness: number;
  community: CommunitySupply;
  holding: Readonly<Partial<Record<MachineItemId, number>>>;
  /** Businesses the farmer has bought. */
  owns: Readonly<Record<Business, boolean>>;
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
export const rainy: When = (c) => c.rainy;
export const morning: When = (c) => c.hour >= 5 && c.hour < 11;
export const evening: When = (c) => c.hour >= 17.5 && c.hour < 21.5;
export const late: When = (c) => c.hour >= 21.5 || c.hour < 5;
