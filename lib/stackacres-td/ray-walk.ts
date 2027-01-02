import { advance, findPath, footClear, lineClear, steppedClear, type Grid, type Point } from "./movement";
import { facingToward } from "./npc-mind";
import type { Pose } from "./npc-routine";

/** Ray walks the same paths as the farmer, leaving room to swing a tool or turn and talk. */
export class RayWalk {
  private path: Point[] = [];
  private nextPath = 0;
  private lastGrid?: Grid;
  pose: Pose = { area: "homestead", x: 284, y: 396, facing: "right", doing: "idle", speed: 0 };

  private headingHome = false;

  /** Return to the regular timetable at the gate, or if a building cuts off the way out. */
  walkHome(grid: Grid, gate: Point, now: number, dt: number, talking: boolean): boolean {
    if (!this.headingHome) {
      this.headingHome = true;
      this.nextPath = 0;
    }
    this.step(grid, gate, now, dt, talking);
    return !talking && !this.path.length;
  }

  step(grid: Grid, farmer: Point, now: number, dt: number, talking: boolean) {
    let from = this.pose;
    if (grid !== this.lastGrid) {
      this.lastGrid = grid;
      this.nextPath = 0;
      if (!footClear(grid, from)) from = { ...from, ...steppedClear(grid, from, farmer) };
    }
    const distance = Math.hypot(farmer.x - from.x, farmer.y - from.y);
    const waiting = talking || (!this.headingHome && distance <= 36 && lineClear(grid, from, farmer));
    if (!waiting && now >= this.nextPath) {
      this.path = findPath(grid, from, farmer);
      this.nextPath = now + 320;
    }
    const speed = distance > 105 ? 88 : 52;
    const { at: next, path } = advance(from, this.path, waiting ? 0 : dt * speed / 1000);
    this.path = path;
    const moving = next.x !== from.x || next.y !== from.y;
    const face = moving ? next : farmer;
    this.pose = {
      area: "homestead", x: next.x, y: next.y, doing: moving ? "walk" : "idle", speed: moving ? speed : 0,
      facing: facingToward(face.x - from.x, face.y - from.y, from.facing),
    };
  }
}
