/** The cars that call in town: where they drive, and how they stop for whoever is in the road. */

import { tileKey, type Grid, type Point } from "./movement";
import type { Body } from "./elbow-room";

/** One car comes by every so often, each taking its turn. */
export const VISIT_MS = 36_000;
export const DRIVE_MS = 34_000;

export interface CarPose extends Point {
  /** Which of its twelve headings, starting west and turning through south: 0 heads left, 6 heads right. */
  frame: number;
}

export function carAt(ms: number): CarPose {
  const t = ms / 1000;
  // Brake before the zebra crossing. Follow the planted roundabout from the north lane to the south lane before
  // leaving town.
  if (t < 9) return { x: t < 6 ? 2050 - 40 * t : 1790 + 20 * Math.max(0, 7 - t) ** 2, y: 756, frame: 0 };
  if (t < 15.5) return { x: t < 10 ? 1790 - 45 * (t - 9) ** 2 : 1745 - (454 / 5.5) * (t - 10), y: 756, frame: 0 };
  if (t < 21.5) {
    const angle = -0.237 - ((t - 15.5) / 6) * (Math.PI * 2 - 0.474);
    // The tangent turns through north, west, south and east.
    const frame = (Math.round(3 - (angle * 6) / Math.PI) + 6) % 12;
    return { x: 1208 + 85 * Math.cos(angle), y: 776 + 85 * Math.sin(angle), frame };
  }
  return { x: 1291 + (t - 21.5) * 90, y: 796, frame: 6 };
}

export interface Drive {
  /** How far through its visit it is. Stands still while the car does. */
  ms: number;
  /** 0 stopped, 1 at its own speed. */
  pace: number;
}

/** The ground under a car, from its middle: along the road, and to either side. */
const HALF_LENGTH = 31;
const HALF_WIDTH = 13;
const MIDDLE_DOWN = 4;
/** Room it leaves in front of somebody. */
const STOP_SHORT = 12;
const LOOK_AHEAD_MS = 520;
const EASE_MS = 260;

export function carBody(ms: number): Body {
  const { x, y } = carAt(ms);
  return { x, y: y + MIDDLE_DOWN, rx: HALF_LENGTH + 8, ry: HALF_WIDTH + 5 };
}

function under(ms: number, p: Point, spare: number): boolean {
  const { x, y } = carAt(ms);
  return Math.abs(p.x - x) < HALF_LENGTH + spare && Math.abs(p.y - y - MIDDLE_DOWN) < HALF_WIDTH + 3;
}

export function roadClear(ms: number, inRoad: readonly Point[]): boolean {
  // The way it is about to drive, not the ground it is on: someone beside its back wheels is no reason to stop.
  const here = carAt(ms);
  return !inRoad.some((p) => {
    for (let ahead = 0; ahead <= LOOK_AHEAD_MS; ahead += 65) {
      if (!under(ms + ahead, p, STOP_SHORT)) continue;
      const next = carAt(ms + ahead + 65);
      const now = carAt(ms + ahead);
      if ((p.x - here.x) * (next.x - now.x) + (p.y - here.y) * (next.y - now.y) >= 0) return true;
    }
    return false;
  });
}

export function driveOn(drive: Drive, delta: number, inRoad: readonly Point[]): Drive {
  const dt = Math.min(delta, 100);
  const step = dt / EASE_MS;
  const pace = roadClear(drive.ms, inRoad) ? Math.min(1, drive.pace + step) : Math.max(0, drive.pace - step * 1.6);
  return { ms: drive.ms + dt * pace, pace };
}

/** Where the other cars are, as points a driver looks out for. */
export function carEnds(ms: number): Point[] {
  const { x, y } = carAt(ms);
  return [{ x: x - HALF_LENGTH, y: y + MIDDLE_DOWN }, { x, y: y + MIDDLE_DOWN }, { x: x + HALF_LENGTH, y: y + MIDDLE_DOWN }];
}

/** Country Road's lanes, between the signalled crossings at the roundabout and by the grocery. */
const ROAD = { fromTx: 85, toTx: 105, fromTy: 47, toTy: 49 };

/** The town as people on foot plan their walks across it: along the pavement, not down the lanes the cars use, until they are at the gate. */
export function offTheRoad(grid: Grid): Grid {
  const blocked = new Set(grid.blocked);
  for (let ty = ROAD.fromTy; ty <= ROAD.toTy; ty++) for (let tx = ROAD.fromTx; tx <= ROAD.toTx; tx++) blocked.add(tileKey(tx, ty));
  return { ...grid, blocked };
}
