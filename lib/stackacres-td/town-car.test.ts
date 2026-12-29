import { describe, expect, it } from "vitest";
import type { Point } from "./movement";
import { DRIVE_MS, carAt, driveOn, type Drive } from "./town-car";

const FRAME_MS = 16;
/** Whether the car's drawn body is over somebody's feet. */
const over = (ms: number, p: Point) => Math.abs(carAt(ms).x - p.x) < 30 && Math.abs(carAt(ms).y + 4 - p.y) < 12;

function drive(from: Drive, ms: number, inRoad: (car: Drive, t: number) => Point[]): { car: Drive; hit: boolean } {
  let car = from;
  let hit = false;
  for (let t = 0; t < ms && car.ms < DRIVE_MS; t += FRAME_MS) {
    const people = inRoad(car, t);
    car = driveOn(car, FRAME_MS, people);
    hit ||= people.some((p) => over(car.ms, p));
  }
  return { car, hit };
}

const off: Drive = { ms: 0, pace: 1 };

describe("a car in town", () => {
  it("drives its whole way with nobody about", () => {
    expect(drive(off, DRIVE_MS + 500, () => []).car.ms).toBeGreaterThanOrEqual(DRIVE_MS);
  });

  it.each([
    ["the near lane", { x: 1500, y: 758 }],
    ["the near lane, at its stop", { x: 1700, y: 764 }],
    ["the roundabout", { x: 1123, y: 780 }],
    ["the far lane", { x: 1500, y: 800 }],
    ["the kerb by the gate", { x: 1900, y: 772 }],
  ])("stops short of somebody standing in %s, and goes on once they have gone", (_name, p) => {
    const held = drive(off, 60_000, () => [p]);
    expect(held.hit).toBe(false);
    expect(held.car.ms).toBeLessThan(DRIVE_MS);
    expect(held.car.pace).toBe(0);
    expect(drive(held.car, DRIVE_MS + 1000, () => []).car.ms).toBeGreaterThanOrEqual(DRIVE_MS);
  });

  it("drives on past somebody on the pavement", () => {
    expect(drive(off, DRIVE_MS + 500, () => [{ x: 1400, y: 720 }]).car.ms).toBeGreaterThanOrEqual(DRIVE_MS);
  });

  it("does not wait for somebody behind it", () => {
    const passed = drive({ ms: 12_000, pace: 1 }, 1000, () => [{ x: carAt(12_000).x + 40, y: 760 }]);
    expect(passed.car.ms).toBeGreaterThan(12_900);
  });

  it("has time to stop for somebody walking out in front of it", () => {
    // He sets off from the kerb a car's length and a half ahead and walks straight across.
    const { hit } = drive({ ms: 12_000, pace: 1 }, 6000, (_car, t) => [{ x: carAt(12_000).x - 95, y: Math.min(764, 726 + (t / 1000) * 72) }]);
    expect(hit).toBe(false);
  });
});
