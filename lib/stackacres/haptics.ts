/** Haptic ticks for the farm: a phone's vibration, and the rumble of a controller in the hand. Silent where there is neither. */

export const TOOL_BUZZ: readonly number[] = [8];

export const CRIT_BUZZ: readonly number[] = [12, 40, 24];

/** A controller that was last touched longer ago than this is lying on the desk, and stays still. */
const PAD_IN_HAND_MS = 10_000;
let padUsedAt = Number.NEGATIVE_INFINITY;

/** Called while a controller's stick or buttons are in use, so only one being held rumbles. */
export function notePadUse(nowMs: number): void {
  padUsedAt = nowMs;
}

export function padInHand(nowMs: number): boolean {
  return nowMs - padUsedAt <= PAD_IN_HAND_MS;
}

/** Chrome's and Firefox's rumble, which the DOM types do not all know. */
type Rumbler = { playEffect?: (kind: string, effect: { duration: number; weakMagnitude: number; strongMagnitude: number }) => Promise<unknown> };

function rumble(pattern: readonly number[]): void {
  if (typeof performance === "undefined" || !padInHand(performance.now())) return;
  const duration = pattern.reduce((total, part) => total + part, 0);
  for (const pad of navigator.getGamepads?.() ?? []) {
    const motor = (pad as (Gamepad & { vibrationActuator?: Rumbler }) | null)?.vibrationActuator;
    // A tick, not a jolt: these mark a tool landing.
    void motor?.playEffect?.("dual-rumble", { duration: Math.max(duration, 30), weakMagnitude: 0.5, strongMagnitude: 0.25 })?.catch(() => undefined);
  }
}

/** Settings has a switch for this, kept as a mark on the page (components/arcade/stackacres-td/use-stick-side.ts). */
const switchedOff = (): boolean => typeof document !== "undefined" && document.documentElement.dataset.saBuzz === "off";

export function buzz(pattern: readonly number[]): void {
  if (switchedOff()) return;
  try {
    navigator.vibrate?.([...pattern]);
    rumble(pattern);
  } catch {
  }
}
