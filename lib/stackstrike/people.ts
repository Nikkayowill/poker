import type { Vec } from "./types";

/**
 * How the people are drawn. Each character is one sheet of 64 px frames, nine
 * columns by four rows: the rows face up, left, down and right, column 0 is
 * standing and columns 1 to 8 are the walk (scripts in art/stackdead build them).
 * The body faces whichever of the four is nearest its heading, the gun is
 * drawn on top and turned to the exact aim.
 */

export const FRAME = 64;
export const COLUMNS = 9;
export const WALK_FRAMES = 8;

export type Facing = "up" | "left" | "down" | "right";
const ROWS: Record<Facing, number> = { up: 0, left: 1, down: 2, right: 3 };

/** The way a body faces for a heading in radians (0 is east, positive turns toward the bottom of the screen). */
export function facingFor(angle: number): Facing {
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  if (Math.abs(x) >= Math.abs(y)) return x >= 0 ? "right" : "left";
  return y >= 0 ? "down" : "up";
}

/** Distance walked per walk frame, in world units. A longer step looks like a stride; a shorter one looks like a shuffle. */
export const STRIDE_PER_FRAME = 11;

/** The frame to show: standing when still, otherwise a step of the walk cycle for how far it has gone. */
export function frameFor(facing: Facing, walked: number, moving: boolean): number {
  const column = moving ? 1 + (Math.floor(walked / STRIDE_PER_FRAME) % WALK_FRAMES) : 0;
  return ROWS[facing] * COLUMNS + column;
}

/** How big each kind is drawn, and which sheets it can wear. A zombie picks one by its id so a crowd is not clones. */
export interface LookDefinition {
  sheets: string[];
  scale: number;
}

export const PEOPLE_SCALE = 1.5;

export const LOOKS: Record<string, LookDefinition> = {
  walker: { sheets: ["walker-0", "walker-1", "walker-2", "walker-3"], scale: PEOPLE_SCALE },
  runner: { sheets: ["runner-0", "runner-1"], scale: PEOPLE_SCALE * 0.95 },
  bloater: { sheets: ["bloater"], scale: PEOPLE_SCALE * 1.3 },
  spitter: { sheets: ["walker-0", "walker-2"], scale: PEOPLE_SCALE * 0.97 },
  armored: { sheets: ["riot"], scale: PEOPLE_SCALE * 1.12 },
  // The boss wears the riot zombie's sheet, twice the size and red in the scene.
  foreman: { sheets: ["riot"], scale: PEOPLE_SCALE * 1.8 },
  // The guardians: a bloater and a runner, blown up and tinted in the scene.
  butcher: { sheets: ["bloater"], scale: PEOPLE_SCALE * 2 },
  drover: { sheets: ["runner-0"], scale: PEOPLE_SCALE * 1.7 },
};

export const SURVIVOR = "survivor";

/** Every sheet the game loads. */
export const SHEETS: string[] = [...new Set([SURVIVOR, ...Object.values(LOOKS).flatMap((look) => look.sheets)])];

export function sheetFor(defId: string, id: number): string {
  const look = LOOKS[defId];
  return look.sheets[id % look.sheets.length];
}

/** A person's feet are this far below the middle of their body (at PEOPLE_SCALE), which is where the hit circle is. */
export const FEET = 20;

/** Where the body's middle sits in the 64 px frame: the sprite is pinned so this point lies on the hit circle's centre. */
export const BODY_ORIGIN = { x: 0.5, y: 0.62 };

/** The guns. Each is a small side-on drawing facing right; `grip` is where the hand holds it, `muzzle` where the shot leaves and `port` where the spent case comes out, in its own pixels. */
export interface GunArt {
  w: number;
  h: number;
  grip: Vec;
  muzzle: Vec;
  port: Vec;
}

export const GUN_ART: Record<string, GunArt> = {
  pistol: { w: 17, h: 13, grip: { x: 5, y: 8 }, muzzle: { x: 17, y: 3 }, port: { x: 8, y: 3 } },
  smg: { w: 31, h: 14, grip: { x: 9, y: 8 }, muzzle: { x: 28, y: 4 }, port: { x: 14, y: 3 } },
  shotgun: { w: 35, h: 10, grip: { x: 11, y: 5 }, muzzle: { x: 33, y: 3 }, port: { x: 9, y: 3 } },
};

/** The gun is drawn at the same pixel size as the people. */
export const GUN_SCALE = PEOPLE_SCALE;

/**
 * Where the front hand is in the 64 px frame for each way the survivor faces. The aiming pose has that arm out
 * at shoulder height (or, facing the camera or away from it, bent in front of the chest), and the gun is
 * pinned to this point and turned about it, so it is always in a hand.
 */
export const AIM_HAND: Record<Facing, Vec> = {
  right: { x: 47, y: 34 },
  left: { x: 17, y: 34 },
  down: { x: 32, y: 44 },
  up: { x: 40, y: 41 },
};

/** Where the hand holds the gun, relative to the body's middle, in world units. */
export function handAt(aim: number): Vec {
  const hand = AIM_HAND[facingFor(aim)];
  return { x: (hand.x - FRAME * BODY_ORIGIN.x) * PEOPLE_SCALE, y: (hand.y - FRAME * BODY_ORIGIN.y) * PEOPLE_SCALE };
}

/**
 * Where a pixel of the drawn gun is in the world, for a gun held at `hand` and turned to `rotation`. A gun
 * facing left is drawn flipped, so what is above the grip stays above it.
 */
export function gunPointAt(hand: Vec, rotation: number, flipped: boolean, id: string, pixel: Vec): Vec {
  const art = GUN_ART[id] ?? GUN_ART.pistol;
  const reach = (pixel.x - art.grip.x) * GUN_SCALE;
  const lift = (pixel.y - art.grip.y) * GUN_SCALE * (flipped ? -1 : 1);
  return {
    x: hand.x + Math.cos(rotation) * reach - Math.sin(rotation) * lift,
    y: hand.y + Math.sin(rotation) * reach + Math.cos(rotation) * lift,
  };
}

/** Where a pixel of the drawn gun is in the world, for a gun held with its grip in the hand and turned to the aim. */
export function gunPoint(body: Vec, aim: number, id: string, pixel: Vec): Vec {
  const hand = handAt(aim);
  return gunPointAt({ x: body.x + hand.x, y: body.y + hand.y }, aim, Math.cos(aim) < 0, id, pixel);
}

/** Where a shot leaves the drawn gun, in world units, for the muzzle flash. */
export function muzzleAt(body: Vec, aim: number, id: string): Vec {
  return gunPoint(body, aim, id, (GUN_ART[id] ?? GUN_ART.pistol).muzzle);
}

/** Where the spent case comes out of the drawn gun. */
export function portAt(body: Vec, aim: number, id: string): Vec {
  return gunPoint(body, aim, id, (GUN_ART[id] ?? GUN_ART.pistol).port);
}
