export type SwipeAxis = "undecided" | "horizontal" | "vertical";

export interface SwipeGesture {
  readonly startX: number;
  readonly startY: number;
  /** Pane width in px, captured at press so a resize mid-drag cannot skew it. */
  readonly width: number;
  readonly axis: SwipeAxis;
  readonly lastX: number;
  readonly lastTime: number;
}

export const AXIS_LOCK_PX = 7;

export const SETTLE_FRACTION = 0.16;

export const EDGE_RESISTANCE = 0.3;

export const FLICK_VELOCITY_PX_MS = 0.55;

export function beginSwipe(
  startX: number,
  startY: number,
  width: number,
  time = 0,
): SwipeGesture {
  return {
    startX,
    startY,
    width: width > 0 ? width : 1,
    axis: "undecided",
    lastX: startX,
    lastTime: time,
  };
}

export function clampPage(page: number, pageCount: number): number {
  if (pageCount <= 0) return 0;
  return Math.min(pageCount - 1, Math.max(0, page));
}

export interface SwipeMove {
  readonly gesture: SwipeGesture;
  /** Px to offset the track by, or null while the gesture is not horizontal. */
  readonly offset: number | null;
  readonly velocity: number;
}

export function trackSwipe(
  gesture: SwipeGesture,
  x: number,
  y: number,
  page: number,
  pageCount: number,
  time = gesture.lastTime,
): SwipeMove {
  const dx = x - gesture.startX;
  const dy = y - gesture.startY;

  let axis = gesture.axis;
  if (axis === "undecided") {
    if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) {
      return { gesture, offset: null, velocity: 0 };
    }
    axis = Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical";
  }

  const dt = Math.max(1, time - gesture.lastTime);
  const velocity = axis === "horizontal" ? (x - gesture.lastX) / dt : 0;
  const moved: SwipeGesture = { ...gesture, axis, lastX: x, lastTime: time };
  if (axis !== "horizontal") return { gesture: moved, offset: null, velocity };

  const atStart = page <= 0 && dx > 0;
  const atEnd = page >= pageCount - 1 && dx < 0;
  return {
    gesture: moved,
    offset: atStart || atEnd ? dx * EDGE_RESISTANCE : dx,
    velocity,
  };
}

export function settleSwipe(
  gesture: SwipeGesture,
  offset: number,
  page: number,
  pageCount: number,
  velocity = 0,
): number {
  if (gesture.axis !== "horizontal") return clampPage(page, pageCount);
  const threshold = gesture.width * SETTLE_FRACTION;
  const flingingNext = velocity <= -FLICK_VELOCITY_PX_MS && offset < 0;
  const flingingPrev = velocity >= FLICK_VELOCITY_PX_MS && offset > 0;
  if (offset <= -threshold || flingingNext) return clampPage(page + 1, pageCount);
  if (offset >= threshold || flingingPrev) return clampPage(page - 1, pageCount);
  return clampPage(page, pageCount);
}
