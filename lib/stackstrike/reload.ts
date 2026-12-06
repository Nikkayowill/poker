/**
 * When things happen during a reload. The reload recordings have their own clicks in them (the magazine
 * coming out, the magazine going in), and a reload takes longer than the recording, so the recording is
 * started late enough that its last click lands on the moment the animation seats the magazine. The same
 * table drives the magazine falling away, so what you see and what you hear stay together.
 */

/** How far through a reload the magazine seats, 0 to 1. The rest is the hand coming back up. */
export const SEAT_AT = 0.8;

/** Where the clicks fall in each recording, in seconds from its start. `out` is the first, `seat` the last. */
export const RELOAD_WAV: Record<string, { out: number; seat: number }> = {
  pistol: { out: 0.505, seat: 1.01 },
  smg: { out: 0.205, seat: 1.165 },
  shotgun: { out: 0.19, seat: 0.675 },
  // The tank guns: the old tank comes off, the new one clunks home.
  flamethrower: { out: 0.25, seat: 1.0 },
  mrfreeze: { out: 0.25, seat: 1.0 },
};

export interface ReloadTimeline {
  /** Seconds after the reload starts to start the recording. */
  delay: number;
  /** Seconds after the reload starts that the magazine comes out. */
  out: number;
  /** Seconds after the reload starts that the new magazine seats. */
  seat: number;
}

export function reloadTimeline(weaponId: string, duration: number): ReloadTimeline {
  const wav = RELOAD_WAV[weaponId] ?? RELOAD_WAV.pistol;
  const seat = duration * SEAT_AT;
  const delay = Math.max(0, seat - wav.seat);
  return { delay, out: delay + wav.out, seat: delay + wav.seat };
}
