/** The four places a chip can be (pot, bet spot, tray, payout), in the chip layer's world units. */

import { CHIP_RADIUS, type Vec3 } from "./scene-config";
import {
  CHIP_RADIUS_M,
  chipAnchor,
  payoutAnchor,
  potAnchor,
  seatTrayAnchor,
} from "./table-anchors";

export interface ChipSpace {
  readonly feltY: number;
  readonly roomUnitsPerWorldUnit: number;
  pot(): Vec3;
  betSpot(slot: number, count: number): Vec3;
  tray(slot: number, count: number): Vec3;
  payout(slot: number, count: number): Vec3;
}

/** Solved so the drawn chip is a real chip's size; every motion constant is tuned against chip-sized distances. */
export const METRES_PER_WORLD_UNIT = CHIP_RADIUS_M / CHIP_RADIUS;

function fromMetres(point: Vec3): Vec3 {
  return {
    x: point.x / METRES_PER_WORLD_UNIT,
    y: point.y / METRES_PER_WORLD_UNIT,
    z: point.z / METRES_PER_WORLD_UNIT,
  };
}

export function racetrackChipSpace(): ChipSpace {
  return {
    feltY: fromMetres(potAnchor()).y,
    roomUnitsPerWorldUnit: METRES_PER_WORLD_UNIT,
    pot: () => fromMetres(potAnchor()),
    betSpot: (slot, count) => fromMetres(chipAnchor(slot, count)),
    tray: (slot, count) => fromMetres(seatTrayAnchor(slot, count)),
    payout: (slot, count) => fromMetres(payoutAnchor(slot, count)),
  };
}
