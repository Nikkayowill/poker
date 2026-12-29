/**
 * The town's four institutions and which of them each supply order feeds. What has been delivered is derived,
 * never stored.
 */

import type { MachineItemId } from "./machine-items";

export const INSTITUTION_IDS = ["shelter", "grocery", "gym", "safety"] as const;
export type InstitutionId = (typeof INSTITUTION_IDS)[number];

export function isInstitutionId(value: string): value is InstitutionId {
  return (INSTITUTION_IDS as readonly string[]).includes(value);
}

export const INSTITUTION_LABELS: Readonly<Record<InstitutionId, string>> = {
  shelter: "Town Shelter",
  grocery: "Market",
  gym: "Community Gym",
  safety: "Fire & Police",
};

export type SupplyInstitution = Extract<InstitutionId, "shelter" | "grocery">;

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

export function supplyInstitutionOf(item: MachineItemId): SupplyInstitution {
  return SHELTER_GOODS.has(item) ? "shelter" : "grocery";
}

export interface FilledSupply {
  readonly item: MachineItemId;
  readonly quantity: number;
}

export type CommunitySupply = Readonly<Record<SupplyInstitution, number>> & {
  readonly lastDelivery?: FilledSupply;
};

export function communitySupplyFrom(filled: readonly FilledSupply[]): CommunitySupply {
  const totals = { shelter: 0, grocery: 0 };
  for (const order of filled) totals[supplyInstitutionOf(order.item)] += Math.max(0, order.quantity);
  return totals;
}
