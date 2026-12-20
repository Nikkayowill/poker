/**
 * What a tap on the map itself does.
 *
 * The map used to be a picture. Travelling to a district opened the sidebar,
 * and every action a unit afforded was a row in it -- tap the district, wait
 * for the panel, find the row, press Collect. This module is the middle of
 * the shorter loop that replaced it: a finger lands on a hen, the hen is
 * collected, and nothing opens.
 *
 * It decides nothing new. `unitRowAction` in ./district-panel.ts is still the
 * one place that says what a unit affords, and this only re-frames that
 * answer for a surface with no room for a disabled button and a title
 * attribute: a tap either sends something, or it floats a line of text saying
 * why it did not. Same posture as the sidebar's own -- good enough to decide
 * what to send, never a promise; the server still refuses a stale or racing
 * action and its refusal carries the true list back.
 *
 * Kept out of the scene on purpose. stackacres-scene.ts paints and reports
 * where a finger landed; it has never known what a unit costs or yields and
 * this does not start telling it.
 */

import { unitRowAction } from "./district-panel";
import type { StackAcresUnitSnapshot } from "./units";
import type { StackAcresInventory } from "./inventory";

/** What a tap on a unit resolves to. `refused` never reaches the network. */
export type StackAcresTapAction =
  | { kind: "collect"; unitId: string }
  | { kind: "feed"; unitId: string }
  | { kind: "water"; unitId: string }
  | { kind: "clear"; unitId: string }
  /**
   * Nothing to send, and the line of text to float where the finger landed.
   *
   * `why` splits the two very different things this shape carries, because
   * they do not sound the same. "blocked" is a real no -- the barn is empty,
   * the clearing fee is more Gold than you have -- and takes the knock on
   * wood. "waiting" is a unit that is simply still growing, which is the
   * commonest tap there is on a farm full of crops and is a question rather
   * than a refusal; answering that with an error noise every few seconds is
   * how a farm turns into a nagging one. Both still float their line.
   */
  | { kind: "refused"; reason: string; why: "blocked" | "waiting" };

/** "12m", "3h 20m", "any moment" -- how long until a working unit is ready.
 *  Shared with the sidebar's own rows so the two never word it differently. */
/** How long a crop has left, in growing days: one more per night it is watered. */
export function cropWaitLabel(unit: Pick<StackAcresUnitSnapshot, "growDays" | "daysGrown">): string {
  const left = Math.max(1, (unit.growDays ?? 1) - (unit.daysGrown ?? 0));
  return `Ready in ${left} ${left === 1 ? "day" : "days"} if you water it`;
}

export function timeLeftLabel(readyAtIso: string, nowMs: number): string {
  const ms = Date.parse(readyAtIso) - nowMs;
  if (!Number.isFinite(ms) || ms <= 0) return "any moment";
  const minutes = Math.ceil(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
}

/**
 * The one thing tapping this unit does right now.
 *
 * A working unit is the interesting case: the sidebar leaves its row with no
 * button at all, which is fine in a list that already prints the countdown
 * beside it. On the map there is no countdown -- so a tap floats one rather
 * than doing nothing, because a target that sometimes silently ignores you
 * reads as broken rather than as not-ready.
 */
export function tapActionFor(
  unit: StackAcresUnitSnapshot,
  context: { feed: number; gold: number; nowMs: number; shelfFeed?: StackAcresInventory },
): StackAcresTapAction {
  const action = unitRowAction(unit, { feed: context.feed, gold: context.gold, shelfFeed: context.shelfFeed });
  switch (action.kind) {
    case "collect":
      return { kind: "collect", unitId: unit.id };
    case "feed":
      return action.disabled
        ? { kind: "refused", reason: action.reason ?? "Not now.", why: "blocked" }
        : { kind: "feed", unitId: unit.id };
    // Never refused: watering spends nothing, so there is no "you are out of"
    // branch for it the way there is for feed.
    case "water":
      return { kind: "water", unitId: unit.id };
    case "clear":
      return action.disabled
        ? { kind: "refused", reason: action.reason ?? "Not now.", why: "blocked" }
        : { kind: "clear", unitId: unit.id };
    // A hog or steer is shipped from Hank's sale barn in town, never collected on the farm.
    case "ship":
      return { kind: "refused", reason: "Ready to sell. Take it to the sale barn in town.", why: "waiting" };
    // Retiring is deliberately not a tap. It refunds nothing, so it stays two
    // deliberate presses behind the sidebar's own confirmation rather than
    // riding on a finger that landed on an animal.
    case "retire":
    case "none":
      return {
        kind: "refused",
        reason: unit.growDays != null ? cropWaitLabel(unit) : `Ready in ${timeLeftLabel(unit.readyAt, context.nowMs)}`,
        why: "waiting",
      };
  }
}
