/**
 * What a tap on the map does. Good enough to decide what to send, never a promise: the server still refuses a
 * stale action.
 */

import { baseYieldQuantity } from "./items";
import { unitRowAction } from "./district-panel";
import { batchFor, cropDaysLeft, dayCount, type StackAcresUnitSnapshot } from "./units";
import type { StackAcresInventory } from "./inventory";

type StackAcresTapAction =
  | { kind: "collect"; unitId: string }
  | { kind: "feed"; unitId: string }
  | { kind: "water"; unitId: string }
  | { kind: "clear"; unitId: string }
  | { kind: "refused"; reason: string; why: "blocked" | "waiting" };

function cropWaitLabel(unit: StackAcresUnitSnapshot): string {
  const days = dayCount(cropDaysLeft(unit));
  // Watering by hand can win back what the weather took, and then there is nothing to say.
  const hurt = batchFor(unit) < baseYieldQuantity(unit.stock) ? ". Bad weather took one from this bed" : "";
  return `${unit.state === "dry" ? `Ready in ${days} if you water it` : `No water needed today. Ready in ${days}`}${hurt}`;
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
    case "water":
      return { kind: "water", unitId: unit.id };
    case "clear":
      return action.disabled
        ? { kind: "refused", reason: action.reason ?? "Not now.", why: "blocked" }
        : { kind: "clear", unitId: unit.id };
    case "ship":
      return { kind: "refused", reason: "Ready to sell. Take it to the sale barn in town.", why: "waiting" };
    case "retire":
    case "none":
      return {
        kind: "refused",
        reason: unit.growDays != null ? cropWaitLabel(unit) : `Ready in ${timeLeftLabel(unit.readyAt, context.nowMs)}`,
        why: "waiting",
      };
  }
}
