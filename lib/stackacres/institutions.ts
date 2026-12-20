/**
 * The town's four institutions that the farm's revival supports (docs/stackacres-direction.md section 0),
 * and which of them each supply order feeds.
 *
 * WHAT HAS BEEN DELIVERED IS DERIVED, NEVER STORED. Every fulfilled Supply Board order stays in
 * `homestead_contracts` for good (only an OPEN order is ever deleted, by the prestige reset), so the running
 * totals are added up from those rows. Same posture as ./shop-locks.ts: no counter to drift, no migration, and
 * every order filled before this existed already counts.
 */

import type { MachineItemId } from "./machine-items";

export const INSTITUTION_IDS = ["shelter", "grocery", "gym", "safety"] as const;
export type InstitutionId = (typeof INSTITUTION_IDS)[number];

export function isInstitutionId(value: string): value is InstitutionId {
  return (INSTITUTION_IDS as readonly string[]).includes(value);
}

export const INSTITUTION_LABELS: Readonly<Record<InstitutionId, string>> = {
  shelter: "Town Shelter",
  grocery: "City Grocery",
  gym: "Community Gym",
  safety: "Fire & Police",
};

/** The institutions a supply order can be for. The gym and fire/police are restored with repairs, not goods. */
export type SupplyInstitution = Extract<InstitutionId, "shelter" | "grocery">;

/** Fresh goods stock the grocery; cooked meals and blankets go to the shelter. */
const SHELTER_GOODS = new Set<MachineItemId>([
  "fish_fry",
  "fish_chowder",
  "catfish_stew",
  "stew",
  "pot_pie",
  "meat_pie",
  "venison_stew",
  "wool_blanket",
]);

/** Who a supply order for `item` feeds. */
export function supplyInstitutionOf(item: MachineItemId): SupplyInstitution {
  return SHELTER_GOODS.has(item) ? "shelter" : "grocery";
}

/** One filled order, as far as the totals care. */
export interface FilledSupply {
  readonly item: MachineItemId;
  readonly quantity: number;
}

/** Units delivered to each institution that takes goods, added up from every filled order. */
export type CommunitySupply = Readonly<Record<SupplyInstitution, number>>;

export function communitySupplyFrom(filled: readonly FilledSupply[]): CommunitySupply {
  const totals = { shelter: 0, grocery: 0 };
  for (const order of filled) totals[supplyInstitutionOf(order.item)] += Math.max(0, order.quantity);
  return totals;
}
