import { mulberry32 } from "@/lib/seeded-random";
import { smoothstep } from "./maths";

export const DIRECTIONS = 16;
const STEP = 2 * Math.PI / DIRECTIONS;

/** Map bearings run clockwise from east, with south pointing down the screen. */
export function bearingOf(from: { x: number; y: number }, to: { x: number; y: number }): number {
  return (Math.round(Math.atan2(to.y - from.y, to.x - from.x) / STEP) + DIRECTIONS) % DIRECTIONS;
}

function windBearing(seed: number): number {
  return Math.floor(mulberry32((Math.trunc(seed) ^ 0x1eaf) >>> 0)() * DIRECTIONS);
}

function gusts(seed: number) {
  const random = mulberry32((Math.trunc(seed) ^ 0x71d) >>> 0);
  return { peak: 0.55 + random() * 0.45, random };
}

/** The prevailing wind carries scent on the trail. */
export function trailWind(seed: number) {
  const angle = windBearing(seed) * STEP;
  const { peak: force } = gusts(seed);
  return { x: Math.cos(angle), y: Math.sin(angle), force };
}

/** Only the component blowing across the sight moves a shot sideways.
 * Standalone practice and older clients have no trail bearing. */
export function windFor(seed: number, ms: number, bearing?: number): number {
  const { peak, random } = gusts(seed);
  let across = random() < 0.5 ? -1 : 1;
  if (bearing !== undefined) {
    const angle = windBearing(seed) - bearing;
    if (angle % (DIRECTIONS / 2) === 0) return 0;
    across = Math.sin(angle * STEP);
  }
  const period = 5_200 + random() * 3_000;
  const wave = Math.cos(2 * Math.PI * (ms / period + random()));
  return across * (0.2 + (peak - 0.2) * smoothstep((1 + wave) / 2));
}
