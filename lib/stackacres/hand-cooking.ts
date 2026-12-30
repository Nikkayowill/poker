/**
 * Cooking a dish by hand at home. Doing it well earns a taste from the pan: energy on the spot. Never Gold and never
 * more food, so the button beside it stays a fair choice for anyone who would rather not play the rounds.
 */

import { ENERGY_MAX } from "./energy";
import { COOK_STEPS, MAX_PRESSES, cookScore } from "./restaurant-cooking";
import type { DishId } from "./restaurant-menu";

/** What the hands did, one list of presses a round. The server scores it again. */
export interface HandCooked {
  readonly seed: number;
  readonly rounds: readonly (readonly number[])[];
}

/** Best first. Well done buys back one fishing cast, and perfect a whole stalk. */
export const TASTES = [
  { from: 0.9, energy: 10, word: "Perfect!" },
  { from: 0.65, energy: 5, word: "Well done!" },
] as const;

export function handCookScore(dish: DishId, { seed, rounds }: HandCooked): number {
  const total = COOK_STEPS.reduce((sum, step, i) => sum + cookScore(step, seed + i, (rounds[i] ?? []).slice(0, MAX_PRESSES), dish), 0);
  return total / COOK_STEPS.length;
}

export function tasteEnergy(score: number): number {
  return TASTES.find((taste) => score >= taste.from)?.energy ?? 0;
}

/** What the round came to, once the dish is made. `energy` is the level before the taste. */
export function tasteNote(score: number, energy: number): string {
  const taste = TASTES.find((each) => score >= each.from);
  const scored = `You scored ${Math.round(score * 100)}%.`;
  if (!taste) return `${scored} Reach ${TASTES[TASTES.length - 1].from * 100}% and you get a taste.`;
  const gained = Math.min(taste.energy, ENERGY_MAX - energy);
  return `${taste.word} ${scored} ${gained > 0 ? `A taste from the pan gave you ${gained} energy.` : "You’re too full for a taste."}`;
}
