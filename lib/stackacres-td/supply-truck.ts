import type { Point } from "./movement";

/**
 * Where the Supply Truck drives (lib/stackacres/supply-bus.ts holds its calendar and cargo). It comes in from off
 * the map along a road, parks, and later drives back out the way it came, so it never appears or vanishes in view.
 *
 * Pure, so the routes are tested against each map's walk grid (supply-truck.test.ts).
 */

export type TruckFacing = "right" | "up" | "left" | "down";

export interface TruckRoute {
  /** From off the map to where it parks, one straight leg per turn. */
  readonly path: readonly Point[];
  /** Where the farmer stands to load it, beside the parked truck. */
  readonly stand: Point;
}

/** `path` points are the middle of the truck's wheelbase on the road. */
export const TRUCK_ROUTES: Readonly<Record<"homestead" | "city", TruckRoute>> = {
  // In through the Homestead's east gate along the dirt road, parked short of the barn yard.
  homestead: { path: [{ x: 1140, y: 528 }, { x: 880, y: 528 }], stand: { x: 880, y: 506 } },
  // In from the east gate along the civic block's road and the east street, down to the street below the market.
  city: {
    path: [{ x: 1800, y: 396 }, { x: 872, y: 396 }, { x: 872, y: 648 }, { x: 744, y: 648 }],
    stand: { x: 744, y: 622 },
  },
};

/** How long it takes to drive in, and to drive out, in game hours. */
export const TRUCK_DRIVE_HOURS = 0.25;

/**
 * The truck's ground footprint around its path point, by facing: what it covers on the road. Its picture stands
 * taller than this; the rest is its body above the wheels.
 */
export function truckFootprint(facing: TruckFacing): { halfW: number; up: number; down: number } {
  return facing === "left" || facing === "right" ? { halfW: 58, up: 12, down: 12 } : { halfW: 22, up: 52, down: 52 };
}

function facingOf(a: Point, b: Point): TruckFacing {
  if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) return b.x >= a.x ? "right" : "left";
  return b.y >= a.y ? "down" : "up";
}

export function pathLength(path: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  return total;
}

/** The point `share` (0 to 1) of the way along `path`, and which way it is heading there. */
export function alongPath(path: readonly Point[], share: number): { at: Point; facing: TruckFacing } {
  let left = Math.max(0, Math.min(1, share)) * pathLength(path);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const leg = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= leg || i === path.length - 1) {
      const t = leg === 0 ? 1 : Math.min(1, left / leg);
      return { at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, facing: facingOf(a, b) };
    }
    left -= leg;
  }
  return { at: path[0], facing: "left" };
}

export interface TruckPose {
  at: Point;
  facing: TruckFacing;
  /** Standing at its stop, loadable. */
  parked: boolean;
}

/**
 * Where the truck is at `hour` on a day it is here, between `arrives` and `leaves`; null outside that.
 * It reaches its stop `TRUCK_DRIVE_HOURS` after it arrives and pulls out that long before it leaves.
 */
export function truckPoseAt(route: TruckRoute, hour: number, arrives: number, leaves: number): TruckPose | null {
  if (hour < arrives || hour >= leaves) return null;
  const path = route.path;
  const comingIn = (hour - arrives) / TRUCK_DRIVE_HOURS;
  if (comingIn < 1) return { ...alongPath(path, comingIn), parked: false };
  const goingOut = (hour - (leaves - TRUCK_DRIVE_HOURS)) / TRUCK_DRIVE_HOURS;
  if (goingOut <= 0) {
    const last = path.length - 1;
    return { at: path[last], facing: facingOf(path[last - 1], path[last]), parked: true };
  }
  return { ...alongPath([...path].reverse(), goingOut), parked: false };
}
