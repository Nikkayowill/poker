import { describe, expect, it } from "vitest";
import { TRUCK_DRIVE_HOURS, TRUCK_ROUTES, truckHeldUp, truckLate, truckPoseAt } from "./supply-truck";

describe("the Supply Truck's day", () => {
  const route = TRUCK_ROUTES.city;

  it("is gone before it arrives and after it leaves", () => {
    expect(truckPoseAt(route, 6.9, 7, 18)).toBeNull();
    expect(truckPoseAt(route, 18, 7, 18)).toBeNull();
  });

  it("comes in from the start of its route, parks, and goes back out the way it came", () => {
    expect(truckPoseAt(route, 7, 7, 18)).toEqual({ at: route.path[0], facing: "left", parked: false });
    expect(truckPoseAt(route, 7 + TRUCK_DRIVE_HOURS, 7, 18)).toMatchObject({ at: route.path[3], facing: "left", parked: true });
    expect(truckPoseAt(route, 12, 7, 18)?.parked).toBe(true);
    const leaving = truckPoseAt(route, 18 - TRUCK_DRIVE_HOURS / 2, 7, 18);
    expect(leaving?.parked).toBe(false);
    const pathLength = route.path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - route.path[i].x, p.y - route.path[i].y), 0);
    const nearlyGone = truckPoseAt(route, 18 - 0.001, 7, 18)!;
    expect(nearlyGone.facing).toBe("right");
    expect(Math.hypot(nearlyGone.at.x - route.path[0].x, nearlyGone.at.y - route.path[0].y)).toBeLessThan(pathLength * 0.005);
  });
});

describe("somebody in the truck's way", () => {
  const route = TRUCK_ROUTES.city;
  const FRAME_HOURS = TRUCK_DRIVE_HOURS / 1800;

  it.each([
    ["on the road in", { x: 1750, y: 760 }],
    ["at the turn", { x: 1545, y: 742 }],
    ["by where it parks", { x: 1470, y: 729 }],
  ])("is stopped for %s, and the truck still parks once they have gone", (_name, p) => {
    let late = 0;
    let hour = 7;
    const drive = (until: number, inRoad: { x: number; y: number }[]) => {
      for (; hour < until; hour += FRAME_HOURS) {
        const pose = truckPoseAt(route, hour - late, 7, 18)!;
        const across = pose.facing === "left" ? 58 : 22;
        const along = pose.facing === "left" ? 12 : 52;
        for (const q of inRoad) expect(Math.abs(q.x - pose.at.x) < across && Math.abs(q.y - pose.at.y) < along).toBe(false);
        late = truckLate(late, FRAME_HOURS, truckHeldUp(pose, inRoad));
      }
    };
    drive(7.6, [p]);
    expect(truckPoseAt(route, hour - late, 7, 18)!.parked).toBe(false);
    drive(9, []);
    expect(late).toBe(0);
    expect(truckPoseAt(route, hour, 7, 18)!.parked).toBe(true);
  });

  it("pays no heed to people beside or behind it, or once it is parked", () => {
    const pose = truckPoseAt(route, 7.05, 7, 18)!;
    expect(truckHeldUp(pose, [{ x: pose.at.x + 70, y: 756 }, { x: pose.at.x - 70, y: 780 }])).toBe(false);
    expect(truckHeldUp(truckPoseAt(route, 12, 7, 18)!, [{ x: 1386, y: 729 }])).toBe(false);
  });
});
