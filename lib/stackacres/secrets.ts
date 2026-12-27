/**
 * Hidden secrets: tap-to-discover spots around the yard. Items live in `homestead_secret_ledger`, not
 * `homestead_inventory`, which is dead. A secret reshapes an existing payout; it must never credit Gold itself.
 */

import type { WorldRect } from "./world";
import { yardRect } from "./yard";

export const SECRET_ITEM_IDS = ["lucky_poker_dice"] as const;

export type SecretItemId = (typeof SECRET_ITEM_IDS)[number];

export function isSecretItemId(value: string): value is SecretItemId {
  return (SECRET_ITEM_IDS as readonly string[]).includes(value);
}

export interface SecretItemDef {
  id: SecretItemId;
  label: string;
  icon: string;
  rarity: "legendary";
  blurb: string;
}

export const SECRET_ITEM_CATALOGUE: Readonly<Record<SecretItemId, SecretItemDef>> = {
  lucky_poker_dice: {
    id: "lucky_poker_dice",
    label: "Lucky Poker Dice",
    icon: "🎲",
    rarity: "legendary",
    blurb: "Worn smooth by a hundred all-in calls. Somebody buried their luck out here.",
  },
};

export const HIDDEN_ZONE_IDS = ["wishing-well", "loose-board", "windmill-gear"] as const;

export type HiddenZoneId = (typeof HIDDEN_ZONE_IDS)[number];

export function isHiddenZoneId(value: string): value is HiddenZoneId {
  return (HIDDEN_ZONE_IDS as readonly string[]).includes(value);
}

export interface HiddenZoneDef {
  id: HiddenZoneId;
  label: string;
  hint: string;
  bounds: WorldRect;
  /** Rolled at most once per zone per UTC day; `secretZoneAttemptKey` is the real throttle. */
  discoveryChance: number;
}

const HIDDEN_ZONE_DISCOVERY_CHANCE = 0.08;

export const HIDDEN_ZONES: readonly HiddenZoneDef[] = [
  {
    id: "wishing-well",
    label: "The Well",
    hint: "Something glints at the bottom of the well.",
    bounds: yardRect(227, 8, 22, 22),
    discoveryChance: HIDDEN_ZONE_DISCOVERY_CHANCE,
  },
  {
    id: "loose-board",
    label: "Loose Board",
    hint: "A loose board behind the shop.",
    bounds: yardRect(156, -2, 22, 22),
    discoveryChance: HIDDEN_ZONE_DISCOVERY_CHANCE,
  },
  {
    id: "windmill-gear",
    label: "Jammed Gear",
    hint: "A jammed gear on the old windmill.",
    bounds: yardRect(319, 6, 22, 22),
    discoveryChance: HIDDEN_ZONE_DISCOVERY_CHANCE,
  },
];

export function rollSecretDiscovery(zone: HiddenZoneDef, random: () => number): SecretItemId | null {
  return random() < zone.discoveryChance ? "lucky_poker_dice" : null;
}

export const STACKACRES_DICE_CRIT_BONUS = 0.1;

export function effectiveCritChance(baseCritChance: number, boostArmed: boolean): number {
  return boostArmed ? Math.min(1, baseCritChance + STACKACRES_DICE_CRIT_BONUS) : baseCritChance;
}

export const STACKACRES_DICE_UPKEEP_WIPE = 5_000;

/** Clamped at `fee`: paying more than the day owes is never a credit, and a trade can never lower `paidToday`. */
export function nextUpkeepPaidAfterDiceTrade(currentPaidToday: number, fee: number): number {
  return Math.min(fee, Math.max(0, currentPaidToday) + STACKACRES_DICE_UPKEEP_WIPE);
}

/** A ledger flag, not a collectible, stored in the same table. */
export const STACKACRES_DICE_BOOST_ARMED_KEY = "lucky_poker_dice_boost_armed";

export function secretZoneAttemptKey(zoneId: HiddenZoneId, utcDay: string): string {
  return `secret-attempt:${zoneId}:${utcDay}`;
}

export function decrementHeldSecret(
  held: Partial<Record<SecretItemId, number>>,
  itemId: SecretItemId,
): Partial<Record<SecretItemId, number>> {
  const next = { ...held };
  const remaining = (next[itemId] ?? 0) - 1;
  if (remaining > 0) next[itemId] = remaining;
  else delete next[itemId];
  return next;
}
