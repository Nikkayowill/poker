/** A landed fish: it jumps out of the water into the farmer's hands and he holds it up. */
import { FISH_SPECIES, type FishSpecies } from "@/lib/stackacres/fishing";

export interface Point {
  x: number;
  y: number;
}

export const FISH_CELL = 18;

export function fishFrame(species: FishSpecies): number {
  return FISH_SPECIES.indexOf(species);
}

export const FISH_GRAVITY = 0.00025;

export const FISH_APEX_PX = 28;

export const FISH_TURN_MS = 500;

export const FISH_AT_CHEST: Point = { x: 0, y: -10 };

export const FISH_HELD: Point = { x: 0, y: -12 };

export const HOLD_FRAME_MS = [140, 90, 90, 600] as const;

export const LIFT_START_MS = HOLD_FRAME_MS[0];

export const LIFT_END_MS = HOLD_FRAME_MS[0] + HOLD_FRAME_MS[1] + HOLD_FRAME_MS[2];

export const SHOW_MS = 1600;

export const DRIP_EVERY_MS = 280;
export const DRIP_FALL_PX = 7;
export const DRIP_MS = 420;

export interface FishFlight {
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
  const eased = 1 - (1 - k) * (1 - k);
  return {
    x: FISH_AT_CHEST.x + (FISH_HELD.x - FISH_AT_CHEST.x) * eased,
    y: FISH_AT_CHEST.y + (FISH_HELD.y - FISH_AT_CHEST.y) * eased,
  };
}
