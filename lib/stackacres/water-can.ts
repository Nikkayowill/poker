/**
 * The watering can.
 *
 * Watering a dry crop by hand spends one unit of water. Tapping the well
 * fills the can back up. Pipes laid off a well water what they reach on
 * their own and never touch the can, which is the point of laying them.
 *
 * A player who has never drawn water has a full can, so nobody starts out
 * stuck. The server, the optimistic layer and the HUD all read this one
 * number.
 */

import { STACKACRES_EQUIPMENT_DEFS, type StackAcresEquipment } from "./hoes";

export const WATER_CAPACITY = 35;

/**
 * What the best can in the shed holds. A can bought later never shrinks the
 * one before it, so this is the largest, and the base can when there is none.
 */
export function waterCapacity(owned: readonly StackAcresEquipment[]): number {
  return owned.reduce((best, kind) => Math.max(best, STACKACRES_EQUIPMENT_DEFS[kind].capacity ?? 0), WATER_CAPACITY);
}
