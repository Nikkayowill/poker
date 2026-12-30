/** The watering can. */

import { CARE_BONUS_CAP } from "./barn";
import { STACKACRES_CATALOGUE, type StackAcresCrop } from "./catalogue";
import { STACKACRES_EQUIPMENT_DEFS, type StackAcresEquipment } from "./hoes";

export const WATER_CAPACITY = 35;

/** What the best can in the shed holds. */
export function waterCapacity(owned: readonly StackAcresEquipment[]): number {
  return owned.reduce((best, kind) => Math.max(best, STACKACRES_EQUIPMENT_DEFS[kind].capacity ?? 0), WATER_CAPACITY);
}

/**
 * The most a crop gives on top when the player waters it: one for each watering, once a farm day, up to the cap.
 * Rain, sprinklers and Earl add nothing.
 */
export function handWaterExtra(crop: StackAcresCrop, farmDays: number): number {
  return STACKACRES_CATALOGUE[crop].needsWater ? Math.min(CARE_BONUS_CAP, farmDays) : 0;
}
