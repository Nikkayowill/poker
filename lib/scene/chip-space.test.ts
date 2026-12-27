import { describe, expect, it } from "vitest";
import { METRES_PER_WORLD_UNIT, racetrackChipSpace } from "./chip-space";
import { FELT as RACETRACK_FELT, SEAT_COUNT } from "./table-anchors";

function stadiumSignedDistance(point: { x: number; z: number }, halfLength: number, halfWidth: number): number {
  const straightHalf = Math.max(0, halfLength - halfWidth);
  const clampedX = Math.max(-straightHalf, Math.min(straightHalf, point.x));
  return Math.hypot(point.x - clampedX, point.z) - halfWidth;
}

describe("the racetrack space", () => {
  const space = racetrackChipSpace();
  const metres = (value: number) => value * METRES_PER_WORLD_UNIT;

  it("launches bets from the rail, outside the cloth but on the table", () => {
    for (let slot = 0; slot < SEAT_COUNT; slot += 1) {
      const tray = space.tray(slot, SEAT_COUNT);
      const plan = { x: metres(tray.x), z: metres(tray.z) };
      const outsideFelt = stadiumSignedDistance(plan, RACETRACK_FELT.halfLength, RACETRACK_FELT.halfWidth);
      expect(outsideFelt).toBeGreaterThan(0);
    }
  });
});
