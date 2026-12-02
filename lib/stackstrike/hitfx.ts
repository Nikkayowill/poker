/**
 * How a blow looks: the squash a zombie takes when it is hit, the way a body falls and fades, and the spray
 * of blood thrown along the shot. Pure, so it can be tested; the scene only draws what this says.
 */

/** Seconds a body takes to hit the ground, lies there, and fades out. */
export const CORPSE = { fall: 0.32, lie: 3, fade: 1.2 } as const;

/** Most bodies kept on the ground at once, fewer on a slow phone. */
export const CORPSE_CAP = { normal: 24, low: 8 } as const;

/** How a zombie is stretched for a moment after a hit: squashed down and widened, easing back. `left` and `total` are seconds. */
export function hitSquash(left: number, total: number): { x: number; y: number } {
  if (left <= 0 || total <= 0) return { x: 1, y: 1 };
  const strength = Math.min(1, left / total);
  return { x: 1 + 0.16 * strength, y: 1 - 0.12 * strength };
}

export interface CorpsePose {
  /** Radians the body has tipped over, turning about its feet. */
  tilt: number;
  alpha: number;
  /** True once it has faded out and can be dropped. */
  gone: boolean;
}

/** Which way a body tips: the side the blow was heading. A blast, with no heading, falls on a side chosen by `fallback`. */
export function fallSide(angle: number | undefined, fallback: number): 1 | -1 {
  if (angle === undefined) return fallback % 2 === 0 ? 1 : -1;
  return Math.cos(angle) >= 0 ? 1 : -1;
}

/** Where a body is `age` seconds after it died: it drops over fast, bounces a little as it lands, lies still, then fades. */
export function corpsePose(age: number, side: 1 | -1): CorpsePose {
  const quarter = (Math.PI / 2) * side;
  if (age < CORPSE.fall) {
    const t = age / CORPSE.fall;
    // Accelerates like something falling.
    return { tilt: quarter * t * t, alpha: 1, gone: false };
  }
  const landed = age - CORPSE.fall;
  // A short rebound off the ground, then flat.
  const bounce = landed < 0.12 ? Math.sin((landed / 0.12) * Math.PI) * 0.08 : 0;
  const tilt = quarter - bounce * side;
  const fading = landed - CORPSE.lie;
  if (fading <= 0) return { tilt, alpha: 1, gone: false };
  if (fading >= CORPSE.fade) return { tilt, alpha: 0, gone: true };
  return { tilt, alpha: 1 - fading / CORPSE.fade, gone: false };
}

export interface Fleck {
  vx: number;
  vy: number;
  size: number;
}

/**
 * Blood thrown by a blow travelling along `angle`. Most of it carries on forward in a cone, the rest
 * flicks back at the shooter. `roll` gives numbers from 0 up to but not including 1.
 */
export function spray(angle: number, count: number, speed: number, roll: () => number, bigger = 1): Fleck[] {
  const flecks: Fleck[] = [];
  for (let n = 0; n < count; n += 1) {
    const back = roll() < 0.2;
    const heading = angle + (back ? Math.PI : 0) + (roll() - 0.5) * (back ? 1.6 : 1.0);
    const pace = speed * (0.35 + roll() * 0.65) * (back ? 0.5 : 1);
    flecks.push({ vx: Math.cos(heading) * pace, vy: Math.sin(heading) * pace, size: (2 + roll() * 2) * bigger });
  }
  return flecks;
}

/**
 * Where the drops from a hit land on the ground: spots scattered along the way the blow was going, some
 * near the wound and some further on, each with a radius. `roll` gives numbers from 0 up to but not including 1.
 */
export function bloodSpots(angle: number, count: number, reach: number, roll: () => number): { dx: number; dy: number; r: number }[] {
  const spots: { dx: number; dy: number; r: number }[] = [];
  for (let n = 0; n < count; n += 1) {
    const heading = angle + (roll() - 0.5) * 0.9;
    const far = reach * (0.2 + roll() * 0.8);
    spots.push({ dx: Math.cos(heading) * far, dy: Math.sin(heading) * far, r: 3 + roll() * 5 });
  }
  return spots;
}
