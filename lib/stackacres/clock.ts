/** The farm's clock: one game day every 15 real minutes, shared by the server and the browser. */

export const STACKACRES_DAY_MS = 15 * 60_000;
export const STACKACRES_HOUR_MS = STACKACRES_DAY_MS / 24;
export const WAKE_HOUR = 6;
export const BEDTIME_HOUR = 18;

export const NOT_SLEEPY = "Not sleepy yet. You can sleep from 6 PM.";

function mod(value: number, by: number): number {
  return ((value % by) + by) % by;
}

function msIntoDay(nowMs: number, offsetMs: number): number {
  return mod(nowMs + offsetMs, STACKACRES_DAY_MS);
}

export function gameHourAt(nowMs: number, offsetMs: number): number {
  return (msIntoDay(nowMs, offsetMs) / STACKACRES_DAY_MS) * 24;
}

export function gameDayAt(nowMs: number, offsetMs: number): number {
  return Math.floor((nowMs + offsetMs) / STACKACRES_DAY_MS);
}

export function growDayAt(nowMs: number, offsetMs: number): number {
  return Math.floor((nowMs + offsetMs - WAKE_HOUR * STACKACRES_HOUR_MS) / STACKACRES_DAY_MS);
}

export interface FarmClock {
  hour: number;
  day: number;
  growDay: number;
}

export function farmClockAt(nowMs: number, offsetMs: number): FarmClock {
  return { hour: gameHourAt(nowMs, offsetMs), day: gameDayAt(nowMs, offsetMs), growDay: growDayAt(nowMs, offsetMs) };
}

export function canSleepAt(hour: number): boolean {
  const h = mod(hour, 24);
  return h >= BEDTIME_HOUR || h < WAKE_HOUR;
}

export function offsetAfterSleep(nowMs: number, offsetMs: number): number {
  const wakeMs = WAKE_HOUR * STACKACRES_HOUR_MS;
  const ahead = mod(wakeMs - msIntoDay(nowMs, offsetMs), STACKACRES_DAY_MS);
  return offsetMs + (ahead === 0 ? STACKACRES_DAY_MS : ahead);
}

export function clockLabel(hour: number): string {
  // The tiny nudge keeps 6:10 from reading 6:00 when the float lands a hair under.
  const tens = Math.floor(mod(hour, 24) * 6 + 1e-9) % (24 * 6);
  const h24 = Math.floor(tens / 6);
  const minutes = (tens % 6) * 10;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${minutes === 0 ? "00" : minutes} ${h24 < 12 ? "AM" : "PM"}`;
}

export function isNightHour(hour: number): boolean {
  return canSleepAt(hour);
}
