/** The cars that call at the town's police station: where they drive, and how they stop for whoever is in the road. */

import { tileKey, type Grid, type Point } from "./movement";
import type { Body } from "./elbow-room";

/** One car comes by every so often, each taking its turn. */
export const VISIT_MS = 24_000;
export const DRIVE_MS = 19_000;

export interface CarPose extends Point {
  /** Which of its seven drawings: 0 heads left, 6 heads right, and the rest are the turn between. */
  frame: number;
}

export function carAt(ms: number): CarPose {
  const t = ms / 1000;
  if (t < 5) return { x: t < 2 ? 1766 - 96 * t : 1526 + 48 * Math.max(0, 3 - t) ** 2, y: 388, frame: 0 };
  if (t < 10) return { x: t < 6 ? 1526 - 40 * (t - 5) ** 2 : 1486 - 80 * (t - 6), y: 388, frame: 0 };
  if (t < 11.6) {
    const angle = ((t - 10) * Math.PI) / 1.6;
    return { x: 1166 - 38 * Math.sin(angle), y: 408 - 20 * Math.cos(angle), frame: Math.round((6 * angle) / Math.PI) };
  }
  const x = 1166 + (t - 11.6) * 82;
  return { x, y: 428 - Math.min(36, Math.max(0, (x - 1570) * 0.36)), frame: 6 };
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

const ROAD = { fromTx: 70, toTx: 102, fromTy: 24, toTy: 27 };

/** The town as people on foot plan their walks across it: along the pavement, not down the lanes the cars use, until they are at the gate. */
export function offTheRoad(grid: Grid): Grid {
  const blocked = new Set(grid.blocked);
  for (let ty = ROAD.fromTy; ty <= ROAD.toTy; ty++) for (let tx = ROAD.fromTx; tx <= ROAD.toTx; tx++) blocked.add(tileKey(tx, ty));
  return { ...grid, blocked };
}
