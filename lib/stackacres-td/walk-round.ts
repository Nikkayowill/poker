/** Keeps the farmer from walking through people, animals and cars, without ever letting them hold him. */

import { gapBetween, stepRound, type Body } from "./elbow-room";
import type { Point } from "./movement";

/** Pressing on into somebody for this long gets him past them, so a doorway someone stands in is never shut. */
export const SQUEEZE_AFTER_MS = 450;

/** Covering this much ground, in map px, is getting on. Less is being held, or working to and fro against a wall. */
const GETTING_ON = 14;
const CLEAR_FOR_MS = 150;

export class WalkRound {
  private heldAt: Point | null = null;
  private heldMs = 0;
  private clearMs = 0;
  private squeezing = false;
  private side = 0;

  reset(): void {
    this.heldAt = null;
    this.heldMs = 0;
    this.clearMs = 0;
    this.squeezing = false;
    this.side = 0;
  }

  /** Where a step from `from` to `to` really takes him. `fits` is the ground alone. */
  step(from: Point, to: Point, bodies: readonly Body[], fits: (p: Point) => boolean, delta: number): Point {
    if (this.squeezing) {
      if (bodies.some((body) => gapBetween(from, body, body) < 1)) return to;
      this.reset();
    }
    const spent = Math.min(delta, 100);
    const round = stepRound(from, to, bodies, fits, this.side);
    const at = round?.at ?? from;
    this.side = round?.side || this.side;
    if (at === to) {
      this.clearMs += spent;
      if (this.clearMs >= CLEAR_FOR_MS) this.reset();
      return at;
    }
    this.clearMs = 0;
    if (!this.heldAt || Math.hypot(at.x - this.heldAt.x, at.y - this.heldAt.y) > GETTING_ON) {
      this.heldAt = from;
      this.heldMs = 0;
    }
    this.heldMs += spent;
    if (this.heldMs < SQUEEZE_AFTER_MS) return at;
    this.squeezing = true;
    return to;
  }

  /**
   * What is left of a tapped walk once somebody has turned him aside. A corner somebody is standing on is skipped, and
   * the end of the walk is reached beside them, or he would circle them for ever. `intoDoor`: he does go on in.
   */
  onward(at: Point, path: Point[], bodies: readonly Body[], intoDoor: boolean): Point[] {
    if (path.length === 0) return path;
    // Not only on the last leg: the Supply Truck waits at the west gate for whoever is in front of it, and he was
    // sent round and round its nose while it did.
    if (intoDoor && nearEnough(at, path[path.length - 1], bodies)) {
      this.squeezing = true;
      return path;
    }
    if (!nearEnough(at, path[0], bodies)) return path;
    return path.slice(1);
  }
}

/** Whether somebody is standing on the very spot he is headed for, and he is as near them as he can come. */
function nearEnough(at: Point, goal: Point, bodies: readonly Body[]): boolean {
  return bodies.some((body) => gapBetween(goal, body, body) < 1 && gapBetween(at, body, body) < 1.2);
}
