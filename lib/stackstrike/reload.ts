/**
 * The recordings have their own clicks and are shorter than a reload, so each starts late enough that its last
 * click lands when the animation seats the magazine.
 */

export const SEAT_AT = 0.8;

/** Seconds from the recording's start: `out` is the first click, `seat` the last. */
export const RELOAD_WAV: Record<string, { out: number; seat: number }> = {
  pistol: { out: 0.505, seat: 1.01 },
  smg: { out: 0.205, seat: 1.165 },
  shotgun: { out: 0.19, seat: 0.675 },
  flamethrower: { out: 0.25, seat: 1.0 },
  mrfreeze: { out: 0.25, seat: 1.0 },
};

export interface ReloadTimeline {
  delay: number;
  out: number;
  seat: number;
}

export function reloadTimeline(weaponId: string, duration: number): ReloadTimeline {
  const wav = RELOAD_WAV[weaponId] ?? RELOAD_WAV.pistol;
  const seat = duration * SEAT_AT;
  const delay = Math.max(0, seat - wav.seat);
  return { delay, out: delay + wav.out, seat: delay + wav.seat };
}
