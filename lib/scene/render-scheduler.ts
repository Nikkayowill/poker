export const IDLE_LINGER_MS = 400;

export interface SchedulerState {
  awake: boolean;
  lastMotionMs: number | null;
}

export const SLEEPING: SchedulerState = { awake: false, lastMotionMs: null };

/** Idempotent: call it whenever anything changes the picture. */
export function markDirty(state: SchedulerState, nowMs: number): SchedulerState {
  if (state.awake && state.lastMotionMs === nowMs) return state;
  return { awake: true, lastMotionMs: nowMs };
}

export function afterFrame(state: SchedulerState, nowMs: number, motion: boolean): SchedulerState {
  if (motion) return { awake: true, lastMotionMs: nowMs };
  if (!state.awake) return state;
  if (state.lastMotionMs === null) return SLEEPING;
  return nowMs - state.lastMotionMs >= IDLE_LINGER_MS ? SLEEPING : state;
}

export function isAwake(state: SchedulerState): boolean {
  return state.awake;
}

export const MAX_FRAME_DELTA_MS = 64;

export function clampDelta(deltaMs: number): number {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return 0;
  return Math.min(deltaMs, MAX_FRAME_DELTA_MS);
}
