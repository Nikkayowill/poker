import { describe, expect, it } from "vitest";
import { TRUCK_DRIVE_HOURS, TRUCK_ROUTES, truckPoseAt } from "./supply-truck";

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
