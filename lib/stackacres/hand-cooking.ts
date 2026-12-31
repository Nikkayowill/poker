import { COOK_STEPS, MAX_PRESSES, cookScore } from "./restaurant-cooking";
import type { DishId } from "./restaurant-menu";

/** Personal feedback only. The server charges for the recipe regardless of score. */
export interface HandCooked {
  readonly seed: number;
  readonly rounds: readonly (readonly number[])[];
}

export function handCookScore(dish: DishId, { seed, rounds }: HandCooked): number {
  const total = COOK_STEPS.reduce((sum, step, i) => sum + cookScore(step, seed + i, (rounds[i] ?? []).slice(0, MAX_PRESSES), dish), 0);
  return total / COOK_STEPS.length;
}

export function cookGrade(score: number): string {
  const grade = score >= 0.9 ? "Perfect!" : score >= 0.65 ? "Well done!" : "Keep practicing!";
  return `${grade} You scored ${Math.round(score * 100)}%.`;
}
