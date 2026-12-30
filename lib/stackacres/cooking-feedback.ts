/** Why a restaurant round scored what it did, in a line. Reads the same presses the score does and never changes it. */

import {
  CHOP, FINISH, PLATE, SECONDARY, TURN_WINDOW,
  chopBeats, cookingStyle, finishPosition, finishTarget, foldSides, heatScore, plateOrder, turnTimes, type CookStep,
} from "./restaurant-cooking";
import type { DishId } from "./restaurant-menu";

const TURNED = { oven: "Rotated", pot: "Stirred", pan: "Flipped", bowl: "Tossed" } as const;

function prepNote(seed: number, presses: readonly number[], dish: DishId): string {
  const folding = cookingStyle(dish) === "oven";
  const sides = foldSides(seed);
  const beats = chopBeats(seed);
  const left = [...presses];
  let hits = 0;
  let wrongWay = 0;
  beats.forEach((beat, i) => {
    const near = left.filter((press) => Math.abs((press % SECONDARY) - beat) <= CHOP.windowMs);
    const right = near.find((press) => !folding || Math.floor(press / SECONDARY) === sides[i]);
    const taken = right ?? near[0];
    if (taken === undefined) return;
    left.splice(left.indexOf(taken), 1);
    if (right === undefined) wrongWay += 1;
    else hits += 1;
  });
  const parts = [`${hits} of ${beats.length} on the beat`];
  if (wrongWay > 0) parts.push(`${wrongWay} the wrong way`);
  if (left.length > 0) parts.push(`${left.length} extra`);
  return `${parts.join(", ")}.${wrongWay + left.length > 0 ? " Those cost points." : ""}`;
}

function cookNote(seed: number, presses: readonly number[], dish: DishId): string {
  const inside = Math.round(heatScore(seed, presses.filter((ms) => ms < SECONDARY), dish) * 100);
  const turns = presses.filter((ms) => ms >= SECONDARY).map((ms) => ms - SECONDARY);
  const targets = turnTimes(seed);
  const hits = targets.filter((target) => turns.some((ms) => Math.abs(ms - target) <= TURN_WINDOW)).length;
  return `In the green ${inside}% of the time. ${TURNED[cookingStyle(dish)]} ${hits} of ${targets.length} on cue.`;
}

function plateNote(seed: number, presses: readonly number[]): string {
  const right = plateOrder(seed).filter((part, i) => presses[i] === part).length;
  const placed = `${right} of ${PLATE.parts} in order.`;
  if (presses.length < PLATE.parts) return `${placed} Time ran out.`;
  if (presses.length === PLATE.parts) return `${placed} You kept your score.`;
  const off = Math.abs(finishPosition(presses[PLATE.parts]) - finishTarget(seed));
  return `${placed} ${off <= FINISH.center ? "The finish hit gold." : off <= FINISH.radius ? "The finish hit green." : "The finish missed."}`;
}

export function roundNote(step: CookStep, seed: number, presses: readonly number[], dish: DishId): string {
  if (step === "prep") return prepNote(seed, presses, dish);
  return step === "cook" ? cookNote(seed, presses, dish) : plateNote(seed, presses);
}
