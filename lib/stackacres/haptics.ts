/** Haptic ticks for the farm. Silent where the browser has no vibrate (iOS Safari, desktops). */

export const TOOL_BUZZ: readonly number[] = [8];

export const CRIT_BUZZ: readonly number[] = [12, 40, 24];

export function buzz(pattern: readonly number[]): void {
  try {
    navigator.vibrate?.([...pattern]);
  } catch {
  }
}
