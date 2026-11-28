import { describe, expect, it } from "vitest";
import { FOOT, advance, approachSpot, findPath, footClear, lineClear, steer, stickVector, tileKey, type Grid } from "./movement";

function grid(rows: string[]): Grid {
  const blocked = new Set<string>();
  rows.forEach((row, ty) => [...row].forEach((c, tx) => c === "#" && blocked.add(tileKey(tx, ty))));
  return { width: rows[0].length, height: rows.length, tile: 16, blocked };
}

const at = (tx: number, ty: number) => ({ x: tx * 16 + 8, y: ty * 16 + 8 });

describe("findPath", () => {
  it("walks straight when nothing is in the way", () => {
    const g = grid(["........", "........", "........"]);
    expect(findPath(g, at(0, 1), at(7, 1))).toEqual([at(7, 1)]);
  });

  it("goes around a signpost instead of stopping against it", () => {
    const g = grid([".....", "..#..", "....."]);
    const path = findPath(g, at(0, 1), at(4, 1));
    expect(path.at(-1)).toEqual(at(4, 1));
    let from = at(0, 1);
    for (const p of path) {
      expect(lineClear(g, from, p)).toBe(true);
      from = p;
    }
  });

  it("walks up to a building when the tap lands on it", () => {
    const g = grid(["......", "...##.", "...##.", "......"]);
    const path = findPath(g, at(0, 2), at(4, 2));
    const end = path.at(-1)!;
    expect(g.blocked.has(tileKey(Math.floor(end.x / 16), Math.floor(end.y / 16)))).toBe(false);
    expect(Math.abs(end.x - at(4, 2).x) + Math.abs(end.y - at(4, 2).y)).toBeLessThanOrEqual(32);
  });

  it("never squeezes diagonally between two blocked corners", () => {
    const g = grid(["#.", ".#"]);
    expect(findPath(g, at(1, 0), at(0, 1))).toEqual([]);
  });
});

describe("advance", () => {
  it("carries leftover distance past a waypoint", () => {
    const { at: pos, path } = advance({ x: 0, y: 0 }, [{ x: 10, y: 0 }, { x: 10, y: 10 }], 15);
    expect(pos).toEqual({ x: 10, y: 5 });
    expect(path).toEqual([{ x: 10, y: 10 }]);
  });
});

describe("stickVector", () => {
  it("ignores a thumb resting near the middle", () => {
    expect(stickVector(5, 5, 50)).toBeNull();
  });

  it("walks at full speed anywhere past the dead zone", () => {
    const justPast = stickVector(0, -12, 50)!;
    expect(justPast).toEqual({ x: 0, y: -1 });
    expect(stickVector(40, 0, 50)).toEqual({ x: 1, y: 0 });
    expect(stickVector(0, 500, 50)).toEqual({ x: 0, y: 1 });
  });
});

describe("approachSpot", () => {
  it("picks the open side nearest wherever he already is, not always the south side", () => {
    const g = grid(["......", "......", "......", "......", "......"]);
    const tree = { x: 48, y: 48 };
    const fromNorth = approachSpot(g, { x: 48, y: 0 }, tree, 16, 32);
    expect(fromNorth.anchor.y).toBeLessThan(tree.y);
    expect(fromNorth.face).toEqual(tree);
    const fromEast = approachSpot(g, { x: 96, y: 48 }, tree, 16, 32);
    expect(fromEast.anchor.x).toBeGreaterThan(tree.x);
  });

  it("falls back to a boxed-in object's one open side", () => {
    // Blocked north, south and west of (40, 40); only east is open.
    const g = grid(["######", "######", "###..#", "######", "######"]);
    const tree = { x: 40, y: 40 };
    const { anchor } = approachSpot(g, { x: 0, y: 40 }, tree, 24, 24);
    expect(footClear(g, anchor)).toBe(true);
    expect(anchor.x).toBeGreaterThan(tree.x);
  });
});

describe("steer", () => {
  it("walks straight across open ground", () => {
    const g = grid(["......", "......", "......"]);
    const to = steer(g, at(1, 1), { x: 1, y: 0 }, 20);
    expect(to.x).toBeCloseTo(at(1, 1).x + 20);
    expect(to.y).toBeCloseTo(at(1, 1).y);
  });

  it("stops his feet at a wall instead of walking into it", () => {
    const g = grid(["...#", "...#", "...#"]);
    const to = steer(g, at(1, 1), { x: 1, y: 0 }, 60);
    expect(footClear(g, to)).toBe(true);
    expect(to.x + FOOT.halfWidth).toBeLessThan(48);
    expect(to.x).toBeGreaterThan(40);
  });

  it("slides along a wall when pushed into it at an angle", () => {
    const g = grid(["#####", ".....", ".....", "....."]);
    const from = { x: 24, y: 16 + FOOT.halfHeight };
    const to = steer(g, from, { x: 1, y: -1 }, 20);
    expect(to.y).toBeCloseTo(from.y);
    expect(to.x).toBeGreaterThan(from.x + 10);
  });

  it("is nudged through a one-tile gateway it is a few pixels off", () => {
    const g = grid(["##.##", ".....", "....."]);
    // Far enough left of the gap that his feet catch its post, pushing straight up.
    let p = { x: 40 - 5, y: 24 };
    for (let i = 0; i < 20; i++) p = steer(g, p, { x: 0, y: -1 }, 2);
    expect(p.y).toBeLessThan(12);
    expect(footClear(g, p)).toBe(true);
  });

  it("stays put pushing straight into a flat wall", () => {
    const g = grid(["#####", ".....", "....."]);
    const from = { x: 40, y: 16 + FOOT.halfHeight };
    expect(steer(g, from, { x: 0, y: -1 }, 10)).toEqual(from);
  });

  it("can always walk back out when a tap walk left his feet over a building's edge", () => {
    const g = grid(["#####", ".....", "....."]);
    const from = { x: 40, y: 17 };
    expect(footClear(g, from)).toBe(false);
    expect(steer(g, from, { x: 0, y: 1 }, 6).y).toBeGreaterThan(from.y);
  });

  it("does not shuffle to and fro when a slanted push runs into a wall and a corner at once", () => {
    // The camera follows him every frame, so a pixel of back-and-forth here shakes the whole view.
    const g = grid(["#.......", "#.......", "#.......", "...#....", "........"]);
    let from = { x: 12, y: 52 };
    const trail: { x: number; y: number }[] = [];
    for (let frame = 0; frame < 90; frame++) {
      from = steer(g, from, { x: -0.7071, y: -0.7071 }, 1.2);
      trail.push(from);
    }
    let reversals = 0;
    for (let i = 2; i < trail.length; i++) {
      const [a, b, c] = [trail[i - 2], trail[i - 1], trail[i]];
      if (Math.sign(b.x - a.x) * Math.sign(c.x - b.x) < 0 || Math.sign(b.y - a.y) * Math.sign(c.y - b.y) < 0) reversals++;
    }
    expect(reversals).toBeLessThanOrEqual(2);
  });

  it("never shuffles to and fro on a slanted push, across a few thousand random walls and corners", () => {
    let seed = 11;
    const random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let n = 0; n < 1500; n++) {
      const blocked = new Set<string>();
      for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) if (random() < 0.25) blocked.add(tileKey(x, y));
      const g: Grid = { width: 8, height: 6, tile: 16, blocked };
      let from = { x: 8 + Math.floor(random() * 100), y: 8 + Math.floor(random() * 70) };
      const lean = (random() < 0.5 ? -1 : 1) * (0.26 + random() * 0.5);
      const dir = random() < 0.5 ? { x: 1, y: lean } : { x: lean, y: -1 };
      const trail: { x: number; y: number }[] = [];
      for (let frame = 0; frame < 90; frame++) {
        from = steer(g, from, dir, 1.2);
        trail.push(from);
      }
      let reversals = 0;
      for (let i = 2; i < trail.length; i++) {
        const [a, b, c] = [trail[i - 2], trail[i - 1], trail[i]];
        if (Math.sign(b.x - a.x) * Math.sign(c.x - b.x) < 0 || Math.sign(b.y - a.y) * Math.sign(c.y - b.y) < 0) reversals++;
      }
      expect(reversals, `case ${n}`).toBeLessThanOrEqual(4);
    }
  });

  it("never leaves the map", () => {
    const g = grid(["...", "...", "..."]);
    const to = steer(g, at(0, 1), { x: -1, y: 0 }, 50);
    expect(to.x - FOOT.halfWidth).toBeGreaterThanOrEqual(0);
  });
});
