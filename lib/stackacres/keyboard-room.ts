const CLEAR_PX = 12;

/**
 * How far to move a field so it shows in what the keyboard leaves of the screen: up until its bottom clears the
 * keyboard, but never so far that its top leaves the screen. Negative is up.
 */
export function liftFor(field: { top: number; bottom: number }, visibleHeight: number): number {
  const up = Math.min(0, visibleHeight - CLEAR_PX - field.bottom);
  return Math.max(up, Math.min(0, CLEAR_PX - field.top));
}
