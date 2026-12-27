import { describe, expect, it } from "vitest";
import { DEALER_ANGLE_DEG, DESKTOP_LANDSCAPE_FRAME, FELT_TOP_Y, SEAT_COUNT, TABLE_WIDTH_M, cameraAtDistance, chipAnchor, dealerAnchor, dealerButtonAnchor, project, seatAnchor, seatAnglesDeg, stadiumRayPoint } from "./table-anchors";

function stadiumSignedDistance(point: { x: number; z: number }, halfLength: number, halfWidth: number): number {
  const straightHalf = Math.max(0, halfLength - halfWidth);
  const clampedX = Math.max(-straightHalf, Math.min(straightHalf, point.x));
  return Math.hypot(point.x - clampedX, point.z) - halfWidth;
}

describe("the dealer", () => {
  it("is at the table, NOT parked behind the players", () => {
    // The regression this replaces: the dealer used to sit metres back,
    // behind the whole seat ring, reading as someone standing in the room.
    const dealer = dealerAnchor();
    for (let slot = 1; slot < SEAT_COUNT; slot += 1) {
      const seat = seatAnchor(slot);
      expect(Math.hypot(dealer.x, dealer.z)).toBeLessThanOrEqual(Math.hypot(seat.x, seat.z) + 1e-9);
    }
  });
});

describe("what sits on the felt", () => {
  it("keeps every seat's bet within reach of its own button", () => {
    for (let slot = 0; slot < SEAT_COUNT; slot += 1) {
      const seat = seatAnchor(slot);
      const chips = chipAnchor(slot);
      const button = dealerButtonAnchor(slot);
      const buttonReach = Math.hypot(seat.x - button.x, seat.z - button.z);
      const chipsReach = Math.hypot(seat.x - chips.x, seat.z - chips.z);
      expect(chipsReach).toBeLessThan(buttonReach + TABLE_WIDTH_M);
    }
  });
});

describe("the camera", () => {
  it("projects a point behind the lens with negative depth rather than NaN", () => {
    const camera = cameraAtDistance(DESKTOP_LANDSCAPE_FRAME, 3);
    const behind = project(camera, { x: 0, y: FELT_TOP_Y, z: camera.position.z + 5 });
    expect(behind.depth).toBeLessThan(0);
    expect(Number.isFinite(behind.x)).toBe(true);
    expect(Number.isFinite(behind.y)).toBe(true);
  });
});

describe("seating a table that is not full", () => {
  it("gives every seat its own place, in ring order", () => {
    for (let count = 2; count <= SEAT_COUNT; count += 1) {
      const angles = seatAnglesDeg(count);
      expect(angles).toHaveLength(count);
      expect(new Set(angles).size).toBe(count);
      for (let slot = 1; slot < count; slot += 1) {
        expect(angles[slot]).toBeGreaterThan(angles[slot - 1]);
      }
    }
  });

  it("never seats a player where the dealer is working", () => {
    for (let count = 2; count <= SEAT_COUNT; count += 1) {
      expect(seatAnglesDeg(count)).not.toContain(DEALER_ANGLE_DEG);
    }
  });
});

describe("stadiumRayPoint", () => {
  const RADII = { halfLength: 0.925, halfWidth: 0.3945 };

  it("lands on the boundary at every angle, not inside it", () => {
    for (let angle = 0; angle < 360; angle += 3) {
      const point = stadiumRayPoint(angle, RADII);
      expect(stadiumSignedDistance(point, RADII.halfLength, RADII.halfWidth)).toBeCloseTo(0, 9);
    }
  });
});
