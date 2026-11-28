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
  armored: { sheets: ["riot"], scale: PEOPLE_SCALE * 1.12 },
};

export const SURVIVOR = "survivor";

/** Every sheet the game loads. */
export const SHEETS: string[] = [SURVIVOR, ...Object.values(LOOKS).flatMap((look) => look.sheets)];

export function sheetFor(defId: string, id: number): string {
  const look = LOOKS[defId];
  return look.sheets[id % look.sheets.length];
}

/** Where the body's middle sits in the 64 px frame: the sprite is pinned so this point lies on the hit circle's centre. */
export const BODY_ORIGIN = { x: 0.5, y: 0.62 };

/** The guns. Each is a small side-on drawing facing right; `grip` is where the hand holds it and `muzzle` where the shot leaves, in its own pixels. */
export interface GunArt {
  w: number;
  h: number;
  grip: Vec;
  muzzle: Vec;
}

export const GUN_ART: Record<string, GunArt> = {
  pistol: { w: 14, h: 11, grip: { x: 5, y: 6 }, muzzle: { x: 14, y: 3 } },
  smg: { w: 29, h: 14, grip: { x: 10, y: 7 }, muzzle: { x: 29, y: 5 } },
  shotgun: { w: 34, h: 8, grip: { x: 11, y: 5 }, muzzle: { x: 34, y: 4 } },
};

/** The gun is drawn at the same pixel size as the people. */
export const GUN_SCALE = PEOPLE_SCALE;

/**
 * Where the hands hold the gun, relative to the body's middle: out toward the aim, a little higher on the body
 * than the hit circle because the chest is above the hips. The reach is longer sideways than up and down, since
 * the screen is a tilted view.
 */
export function handAt(aim: number): Vec {
  return { x: Math.cos(aim) * 13, y: -5 + Math.sin(aim) * 9 };
}

/** The gun is behind the body when the player faces away from the viewer, and over it otherwise. */
export function gunBehind(aim: number): boolean {
  return Math.sin(aim) < -0.55;
}

/** Where a shot leaves the drawn gun, in world units, for the muzzle flash. */
export function muzzleAt(body: Vec, aim: number, id: string): Vec {
  const art = GUN_ART[id] ?? GUN_ART.pistol;
  const hand = handAt(aim);
  const reach = (art.muzzle.x - art.grip.x) * GUN_SCALE;
  const lift = (art.muzzle.y - art.grip.y) * GUN_SCALE * (Math.cos(aim) < 0 ? -1 : 1);
  const across = { x: -Math.sin(aim) * lift, y: Math.cos(aim) * lift };
  return { x: body.x + hand.x + Math.cos(aim) * reach + across.x, y: body.y + hand.y + Math.sin(aim) * reach + across.y };
}
