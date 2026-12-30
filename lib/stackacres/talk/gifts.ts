/** What each person says when they are given something, in their own words. */

import { giftPreference, type NpcId } from "../friendship";
import type { MachineItemId } from "../machine-items";
import { PEOPLE } from "./people";
import type { Line } from "./types";

const text = (line: Line) => (typeof line === "string" ? line : line.say);

export function pleasedToSee(npc: NpcId, random: number): string {
  const lines = PEOPLE[npc].gift ?? [];
  return text(lines[Math.min(lines.length - 1, Math.floor(random * lines.length))] ?? "");
}

/** `points` is their friendship after the gift. It moves with every gift, so two loved gifts in a row get different words. */
export function thanksFor(npc: NpcId, item: MachineItemId, points: number): string {
  const lines = PEOPLE[npc].thanks?.[giftPreference(npc, item)] ?? [];
  return lines[points % lines.length] ?? "";
}

/** What a friend from town calls out on reaching the farm, or nothing for someone who never comes. */
export function visitCall(name: string): string {
  return PEOPLE[name]?.visit?.call ?? "";
}

export function alreadyGifted(npc: NpcId): string {
  return PEOPLE[npc].thanks?.already ?? "";
}
