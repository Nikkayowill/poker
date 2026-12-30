/**
 * A small matter in the life of somebody who takes no gifts. It moves on as the farmer keeps dropping by, and midway
 * they ask what to do. Either answer turns out well: what changes is how it goes, and what they say ever after. It
 * gives nothing and asks for nothing. How far it has got is kept with what they remember (./memory.ts).
 */

import { LONG_AWAY_DAYS } from "../closeness";

interface Advice {
  /** The farmer's answer, as it reads on the button. */
  readonly label: string;
  readonly answer: string;
  /** How it went, a visit at a time. */
  readonly after: readonly [string, string];
  /** Joins their everyday talk once it is all over. */
  readonly since: string;
}

export interface Matter {
  readonly before: readonly [string, string];
  readonly asks: string;
  readonly advice: readonly [Advice, Advice];
}

export interface MatterSoFar {
  /** Steps told: two before the question, the question once it is answered, and two after. */
  readonly told: number;
  /** Which advice they took, or null until they have been given some. */
  readonly advice: 0 | 1 | null;
}

export const NOTHING_YET: MatterSoFar = { told: 0, advice: null };

const ASKED_AT = 2;
export const MATTER_STEPS = 5;
/** They have to know the farmer a little first. */
const FROM_TALKS = 2;

interface Visits {
  readonly talks: number;
  readonly lastDay: number | null;
  readonly matter: MatterSoFar;
}

/**
 * What is to be told next, or null if that isn't today. Every other visit, so that something can have happened, and
 * once a day. After a long absence being missed comes first, and their own news keeps till the visit after.
 */
export function matterDue(matter: Matter, { talks, lastDay, matter: so }: Visits, day: number): { say: string; asks: boolean } | null {
  if (lastDay === day || (lastDay !== null && day - lastDay >= LONG_AWAY_DAYS)) return null;
  if (talks < FROM_TALKS || talks % 2 !== 0 || so.told >= MATTER_STEPS) return null;
  if (so.told < ASKED_AT) return { say: matter.before[so.told], asks: false };
  if (so.told === ASKED_AT) return { say: matter.asks, asks: true };
  return { say: matter.advice[so.advice ?? 0].after[so.told - ASKED_AT - 1], asks: false };
}
