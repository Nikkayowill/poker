/** The watering can. */

import { STACKACRES_EQUIPMENT_DEFS, type StackAcresEquipment } from "./hoes";

export const WATER_CAPACITY = 35;

/** What the best can in the shed holds. */
export function waterCapacity(owned: readonly StackAcresEquipment[]): number {
  return owned.reduce((best, kind) => Math.max(best, STACKACRES_EQUIPMENT_DEFS[kind].capacity ?? 0), WATER_CAPACITY);
}
