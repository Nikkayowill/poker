/**
 * A landed fish: it jumps out of the water, lands in the farmer's hands and
 * he holds it out in front of him while the catch card says what it is.
 *
 * Timed off Stardew Valley's own catch (decompiled 1.6, FishingRod.cs
 * `doPullFishFromWater` and `tickUpdate`). There the fish flies on a gravity
 * arc from the bobber to the farmer's hands without spinning, and half a
 * second into the flight he turns to face the camera to take it. Stardew's
 * side-on gravity is 0.001 px/ms² on 64px tiles, which is `FISH_GRAVITY` on
 * our 16px ones. Its flights run 0.6 to 1.2 s; the dock's comes out at about
 * one second.
 *
 * The pose is the sheet's `hold_down`, the end of the LimeZu farmer's harvest
 * row (art/stackacres-td/limezu/characters.py): straightening up with both
 * hands out in front of him. The pack has no arms-overhead pose, so the fish
 * stays in his hands. ./fish-catch.test.ts reads the frames out of the sheet
 * so a redraw that moves the hands fails a test instead of drifting.
 *
 * The art is public/stackacres-td/common/fish.png, one 32px cell per
 * species in `FISH_SPECIES` order (art/stackacres-td/fishing/fish_art.py), drawn
 * facing right.
 *
 * Pure and renderer-free, same split as ./pull.ts and ./fishing-cast.ts.
 */
import { FISH_SPECIES, type FishSpecies } from "@/lib/stackacres/fishing";

export interface Point {
  x: number;
  y: number;
}

/** One fish's cell in common/fish.png, square. */
export const FISH_CELL = 32;

/** The fish's frame in common/fish.png. */
export function fishFrame(species: FishSpecies): number {
  return FISH_SPECIES.indexOf(species);
}

/** Stardew's side-on 0.001 px/ms², over four for our 16px tiles. */
export const FISH_GRAVITY = 0.00025;

/** How far above his hands the fish's jump peaks: about two tiles of air, a little over his hat. */
export const FISH_APEX_PX = 28;

/** Stardew turns him to face the camera this far into the flight, ready to take it. */
export const FISH_TURN_MS = 500;

/** Where the fish lands, above his feet: in his hands at his waist (the first `hold_down` frame). */
export const FISH_AT_CHEST: Point = { x: 0, y: -10 };

/** Where he holds it once he has straightened, above his feet: out in front of his chest, under his chin. */
export const FISH_HELD: Point = { x: 0, y: -12 };

/** The `hold_down` frame holds, in order, as characters.py writes them: catch, straighten, straighten, held. */
export const HOLD_FRAME_MS = [140, 90, 90, 600] as const;

/** From the catch until the fish starts up: the first frame, with it at his chest. */
export const LIFT_START_MS = HOLD_FRAME_MS[0];

/** From the catch until he holds it out: the first frame, then the two he straightens through. */
export const LIFT_END_MS = HOLD_FRAME_MS[0] + HOLD_FRAME_MS[1] + HOLD_FRAME_MS[2];

/** How long he shows it off once it is up. A tap lets go sooner. */
export const SHOW_MS = 4200;

/** Drips off the held fish: one about this often, falling this far. */
export const DRIP_EVERY_MS = 280;
export const DRIP_FALL_PX = 7;
export const DRIP_MS = 420;

export interface FishFlight {
  /** Start to landing, in ms. */
  readonly ms: number;
  /** Which way it travels, and so which way its head points: +1 right, -1 left. */
  readonly heading: 1 | -1;
  /** Where it is `t` ms after leaving the water, clamped to the flight. */
  at(t: number): Point;
}

/**
 * The jump from the float to his hands: a real throw under `gravity`, peaking
 * `apex` above whichever end is higher, so it rises fast, hangs, and drops in.
 */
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

/**
 * Where the fish sits on him `t` ms after it lands, above his feet: at his
 * waist for the first frame, rising as he straightens through the next two,
 * then held out in front of him.
 */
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
