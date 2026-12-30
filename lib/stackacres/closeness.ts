/**
 * How close someone in town feels to the farmer, read off the friendship points they already have. Words only: it
 * earns nothing and is stored nowhere.
 */

import type { NpcId } from "./friendship";
import { giftPoints } from "./friendship";
import type { MachineItemId } from "./machine-items";

export type Closeness = 0 | 1 | 2 | 3 | 4;

/** The same steps as Beara's keepsakes, so the words and the keepsakes agree. */
const FROM = [9, 24, 45, 75] as const;
export const FRIEND_FROM = FROM[0];
export const CLOSE_FROM = FROM[1];

const WORDS: readonly ((name: string) => string)[] = [
  (name) => `${name} is getting to know you.`,
  (name) => `${name} thinks of you as a friend.`,
  (name) => `You and ${name} are good friends.`,
  (name) => `${name} counts you among their closest friends.`,
  (name) => `${name} thinks of you as family.`,
];
const NEXT = ["you're friends", "you're good friends", "you're the closest of friends", "you're family"] as const;

export function closenessOf(points: number): Closeness {
  return FROM.filter((from) => points >= from).length as Closeness;
}

export function closenessLine(name: string, points: number): string {
  const now = closenessOf(points);
  if (now === 4) return WORDS[now](name);
  const left = FROM[now] - points;
  return `${WORDS[now](name)} ${left} more friendship ${left === 1 ? "point" : "points"} until ${NEXT[now]}.`;
}

/** Whether the gift just given is what brought them closer. */
export function grewCloser(npc: NpcId, item: MachineItemId, pointsAfter: number): boolean {
  return closenessOf(pointsAfter) > closenessOf(pointsAfter - giftPoints(npc, item));
}

/** Each gift is worth 3 points at most, so this many visits really happened, even on a new phone that never saw them. */
export function visitsShown(points: number): number {
  return Math.ceil(points / 3);
}

/** A farm day is 15 minutes, so this is a real day away from the game. */
export const LONG_AWAY_DAYS = 96;
