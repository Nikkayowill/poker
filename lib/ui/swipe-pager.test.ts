import { describe, expect, it } from "vitest";

import {
  AXIS_LOCK_PX,
  EDGE_RESISTANCE,
  FLICK_VELOCITY_PX_MS,
  SETTLE_FRACTION,
  beginSwipe,
  clampPage,
  settleSwipe,
  trackSwipe,
} from "./swipe-pager";

const WIDTH = 390;
const PAGES = 3;

function drag(dx: number, dy: number, page: number) {
  const start = beginSwipe(0, 0, WIDTH);
  return trackSwipe(start, dx, dy, page, PAGES);
}

describe("axis lock", () => {
  it("stays undecided until movement passes the lock distance", () => {
    const move = drag(AXIS_LOCK_PX - 1, AXIS_LOCK_PX - 1, 0);
    expect(move.gesture.axis).toBe("undecided");
    expect(move.offset).toBeNull();
  });

  it("keeps a vertical gesture vertical even once it wanders sideways", () => {
    const locked = drag(5, 40, 1).gesture;
    const later = trackSwipe(locked, 200, 60, 1, PAGES);
    expect(later.gesture.axis).toBe("vertical");
    expect(later.offset).toBeNull();
    expect(settleSwipe(later.gesture, 0, 1, PAGES)).toBe(1);
  });
});

describe("edge resistance", () => {
  it("damps a drag back past the first pane", () => {
    expect(drag(80, 0, 0).offset).toBeCloseTo(80 * EDGE_RESISTANCE);
  });
});

describe("settling", () => {
  const horizontal = {
    startX: 0,
    startY: 0,
    width: WIDTH,
    axis: "horizontal" as const,
    lastX: 0,
    lastTime: 0,
  };
  const threshold = WIDTH * SETTLE_FRACTION;

  it("advances once the drag clears the threshold", () => {
    expect(settleSwipe(horizontal, -threshold, 0, PAGES)).toBe(1);
  });

  it("snaps back when the drag falls short", () => {
    expect(settleSwipe(horizontal, -threshold + 1, 0, PAGES)).toBe(0);
    expect(settleSwipe(horizontal, threshold - 1, 2, PAGES)).toBe(2);
  });

  it("cannot walk off either end", () => {
    expect(settleSwipe(horizontal, WIDTH, 0, PAGES)).toBe(0);
    expect(settleSwipe(horizontal, -WIDTH, PAGES - 1, PAGES)).toBe(PAGES - 1);
  });

  it("never turns a page on an undecided gesture", () => {
    const idle = {
      startX: 0,
      startY: 0,
      width: WIDTH,
      axis: "undecided" as const,
      lastX: 0,
      lastTime: 0,
    };
    expect(settleSwipe(idle, -WIDTH, 0, PAGES)).toBe(0);
  });
});

describe("velocity", () => {
  const threshold = WIDTH * SETTLE_FRACTION;

  it("carries the most recent sample's speed, not the whole gesture's average", () => {
    const start = beginSwipe(0, 0, WIDTH, 0);
    const slow = trackSwipe(start, 40, 0, 1, PAGES, 500).gesture;
    const fast = trackSwipe(slow, 60, 0, 1, PAGES, 505);
    expect(fast.velocity).toBeCloseTo((60 - 40) / 5);
  });

  it("a fast flick commits the turn short of the distance threshold", () => {
    const start = beginSwipe(0, 0, WIDTH, 0);
    const move = trackSwipe(start, -20, 0, 0, PAGES, 10);
    expect(Math.abs(move.offset ?? 0)).toBeLessThan(threshold);
    expect(move.velocity).toBeLessThanOrEqual(-FLICK_VELOCITY_PX_MS);
    expect(settleSwipe(move.gesture, move.offset ?? 0, 0, PAGES, move.velocity)).toBe(1);
  });
});

describe("clampPage", () => {
  it("survives an empty pager rather than returning -1", () => {
    expect(clampPage(2, 0)).toBe(0);
  });
});
