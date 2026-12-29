import type { Point } from "./movement";

export type TruckFacing = "right" | "up" | "left" | "down";

interface TruckRoute {
  readonly path: readonly Point[];
  readonly stand: Point;
}

export const TRUCK_ROUTES: Readonly<Record<"homestead" | "city", TruckRoute>> = {
  // In by the west gate and parked on the road just inside it, where no tree stands and clear of where the farmer arrives.
  homestead: { path: [{ x: -70, y: 598 }, { x: 96, y: 590 }], stand: { x: 96, y: 612 } },
  city: {
    path: [{ x: 2060, y: 756 }, { x: 1570, y: 756 }, { x: 1520, y: 729 }, { x: 1450, y: 729 }],
    stand: { x: 1450, y: 695 },
  },
};

export const TRUCK_DRIVE_HOURS = 0.25;

export function truckFootprint(facing: TruckFacing): { halfW: number; up: number; down: number } {
  return facing === "left" || facing === "right" ? { halfW: 58, up: 12, down: 12 } : { halfW: 22, up: 52, down: 52 };
}

function facingOf(a: Point, b: Point): TruckFacing {
  if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) return b.x >= a.x ? "right" : "left";
  return b.y >= a.y ? "down" : "up";
}

function pathLength(path: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  return total;
}

function alongPath(path: readonly Point[], share: number): { at: Point; facing: TruckFacing } {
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
  parked: boolean;
}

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

const STOP_SHORT = 18;

/** Whether somebody is close in front of the truck while it drives. */
export function truckHeldUp({ at, facing, parked }: TruckPose, inRoad: readonly Point[]): boolean {
  if (parked) return false;
  const { halfW, up, down } = truckFootprint(facing);
  const sideways = facing === "left" || facing === "right";
  const way = facing === "left" || facing === "up" ? -1 : 1;
  const nose = sideways ? halfW : way < 0 ? up : down;
  return inRoad.some((p) => {
    const dx = p.x - at.x;
    const dy = p.y - at.y;
    const ahead = (sideways ? dx : dy) * way;
    const beside = sideways ? dy > -up - 4 && dy < down + 4 : Math.abs(dx) < halfW + 4;
    return ahead > nose / 2 && ahead < nose + STOP_SHORT && beside;
  });
}

/** How many hours behind its time the truck is: longer while it is held up, and made up on the way. */
export function truckLate(late: number, hoursPassed: number, heldUp: boolean): number {
  const passed = Math.max(0, Math.min(hoursPassed, TRUCK_DRIVE_HOURS / 10));
  return heldUp ? late + passed : Math.max(0, late - passed / 2);
}
