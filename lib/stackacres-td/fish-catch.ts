/**
 * A landed fish arcs into the farmer's hands, then rises above the hat
 * as both arms lift in LPC's hold_down. Coordinates are relative to the feet.
 */
import { FISH_SPECIES, type FishSpecies } from "@/lib/stackacres/fishing";

interface Point {
  x: number;
  y: number;
}

/** One fish's cell in common/fish.png, square. */
export const FISH_CELL = 32;

export function fishFrame(species: FishSpecies): number {
  return FISH_SPECIES.indexOf(species);
}

const FISH_GRAVITY = 0.00025;

const FISH_APEX_PX = 28;

export const FISH_TURN_MS = 500;

export const FISH_AT_CHEST: Point = { x: 0, y: -11 };
const FISH_HELD: Point = { x: 0, y: -36 };

const HOLD_FRAME_MS = [140, 90, 90, 600] as const;

const LIFT_START_MS = HOLD_FRAME_MS[0];

export const LIFT_END_MS = HOLD_FRAME_MS[0] + HOLD_FRAME_MS[1] + HOLD_FRAME_MS[2];

export const DRIP_EVERY_MS = 280;
export const DRIP_FALL_PX = 7;
export const DRIP_MS = 420;

interface FishFlight {
  readonly ms: number;
  readonly heading: 1 | -1;
  at(t: number): Point;
}

export function fishFlight(from: Point, to: Point, apex = FISH_APEX_PX, gravity = FISH_GRAVITY): FishFlight {
  const top = Math.min(from.y, to.y) - apex;
  const up = Math.sqrt((2 * (from.y - top)) / gravity);
  const down = Math.sqrt((2 * (to.y - top)) / gravity);
  const ms = up + down;
  const vx = (to.x - from.x) / ms;
  const vy = -gravity * up;
  return {
    ms,
    heading: to.x >= from.x ? 1 : -1,
    at(t: number): Point {
      const k = Math.min(ms, Math.max(0, t));
      return { x: from.x + vx * k, y: from.y + vy * k + 0.5 * gravity * k * k };
    },
  };
}

export function heldOffset(t: number): Point {
  if (t <= LIFT_START_MS) return FISH_AT_CHEST;
  if (t >= LIFT_END_MS) return FISH_HELD;
  const k = (t - LIFT_START_MS) / (LIFT_END_MS - LIFT_START_MS);
  const eased = k * k * (3 - 2 * k);
  return {
    x: FISH_AT_CHEST.x + (FISH_HELD.x - FISH_AT_CHEST.x) * eased,
    y: FISH_AT_CHEST.y + (FISH_HELD.y - FISH_AT_CHEST.y) * eased,
  };
}
