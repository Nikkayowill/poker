/** How long a list that has just moved up under the finger ignores it, so a double tap never sells the next thing down. */
export const SHIFT_GUARD_MS = 650;

export function shiftGuard(now: () => number = () => performance.now()) {
  let until = -Infinity;
  return {
    moved: () => { until = now() + SHIFT_GUARD_MS; },
    settling: () => now() < until,
  };
}
