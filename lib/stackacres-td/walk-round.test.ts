import { describe, expect, it } from "vitest";
import { PERSON, gapBetween, type Body } from "./elbow-room";
import { footClear, tileKey, type Grid, type Point } from "./movement";
import { SQUEEZE_AFTER_MS, WalkRound } from "./walk-round";

const FRAME_MS = 16;
const STEP = (72 * FRAME_MS) / 1000;

function grid(rows: string[]): Grid {
  const blocked = new Set<string>();
  rows.forEach((row, ty) => [...row].forEach((c, tx) => c === "#" && blocked.add(tileKey(tx, ty))));
  return { width: rows[0].length, height: rows.length, tile: 16, blocked };
}
const person = (x: number, y: number): Body => ({ x, y, ...PERSON });

/** Walks him towards `goal` and gives every place he stood. */
function walk(ground: Grid, from: Point, goal: Point, bodies: Body[], ms: number): Point[] {
  const round = new WalkRound();
  const trail = [from];
  let at = from;
  for (let t = 0; t < ms; t += FRAME_MS) {
    const gap = Math.hypot(goal.x - at.x, goal.y - at.y);
    if (gap < STEP) break;
    const to = { x: at.x + ((goal.x - at.x) / gap) * STEP, y: at.y + ((goal.y - at.y) / gap) * STEP };
    at = round.step(at, to, bodies, (p) => footClear(ground, p), FRAME_MS);
    trail.push(at);
  }
  return trail;
}

const field = grid(Array.from({ length: 10 }, () => ".".repeat(20)));

describe("walking round people", () => {
  it.each([
    ["head on", person(150, 80)],
    ["a little to one side", person(150, 84)],
    ["beside a second person", person(150, 74)],
  ])("goes round somebody %s and gets there", (_name, body) => {
    const bodies = body.y === 74 ? [body, person(150, 90)] : [body];
    const goal = { x: 280, y: 80 };
    const trail = walk(field, { x: 60, y: 80 }, goal, bodies, 8000);
    for (const p of trail) for (const b of bodies) expect(gapBetween(p, b)).toBeGreaterThan(0.93);
    expect(Math.hypot(trail.at(-1)!.x - goal.x, trail.at(-1)!.y - goal.y)).toBeLessThan(2);
  });

  it("is never shut in: a moment's push gets him past someone filling a doorway", () => {
    const lane = grid(["#".repeat(20), ".".repeat(20), "#".repeat(20)]);
    const trail = walk(lane, { x: 60, y: 24 }, { x: 280, y: 24 }, [person(150, 24)], 8000);
    expect(trail.at(-1)!.x).toBeGreaterThan(277);
    // 220 px at 72 px a second, and the push.
    expect(trail.length * FRAME_MS).toBeLessThan((220 / 72) * 1000 + SQUEEZE_AFTER_MS * 2.5);
  });

  it("can always walk off someone he is already on", () => {
    const [first, second] = walk(field, { x: 152, y: 80 }, { x: 280, y: 80 }, [person(150, 80)], 100);
    expect(second.x).toBeGreaterThan(first.x + 1);
  });

  it("skips a corner somebody stands on, and stops beside them at the end, but goes on into a door", () => {
    const [corner, end] = [{ x: 152, y: 82 }, { x: 280, y: 80 }];
    const bodies = [person(150, 80)];
    const round = new WalkRound();
    expect(round.onward({ x: 134, y: 80 }, [corner, end], bodies, false)).toEqual([end]);
    expect(round.onward({ x: 134, y: 80 }, [corner], bodies, false)).toEqual([]);
    expect(round.onward({ x: 100, y: 80 }, [corner], bodies, false)).toEqual([corner]);
    expect(round.onward({ x: 134, y: 80 }, [end], bodies, false)).toEqual([end]);
    expect(round.onward({ x: 137, y: 80 }, [corner], bodies, true)).toEqual([corner]);
    const into = { x: 138, y: 80 };
    expect(round.step({ x: 137, y: 80 }, into, bodies, () => true, FRAME_MS)).toBe(into);
  });

  it("goes out by the west gate while the Supply Truck waits in it for him to move", () => {
    const truck: Body = { x: -25, y: 596, rx: 66, ry: 18 };
    const [corner, gate] = [{ x: 24, y: 600 }, { x: 5, y: 604 }];
    for (const at of [{ x: 27, y: 583 }, { x: 22, y: 581 }]) {
      const round = new WalkRound();
      round.onward(at, [corner, gate], [truck], true);
      const into = { x: at.x, y: at.y + 1 };
      expect(round.step(at, into, [truck], () => true, FRAME_MS)).toBe(into);
    }
  });
});
