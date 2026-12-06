import type { HoldPose } from "./hold";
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
  // The kinds that come after the town wear the old sheets, sized and tinted in the scene to tell them apart.
  leaper: { sheets: ["runner-1"], scale: PEOPLE_SCALE * 0.95 },
  brute: { sheets: ["bloater"], scale: PEOPLE_SCALE * 1.7 },
  shielder: { sheets: ["riot"], scale: PEOPLE_SCALE },
  screamer: { sheets: ["walker-3"], scale: PEOPLE_SCALE * 0.95 },
  rotter: { sheets: ["bloater"], scale: PEOPLE_SCALE * 1.15 },
  mayor: { sheets: ["riot"], scale: PEOPLE_SCALE * 1.9 },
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

/** The guns. Each is a small side-on drawing facing right; `grip` is where the hand holds it, `fore` where the other hand does, `muzzle` where the shot leaves and `port` where the spent case comes out, in its own pixels. */
export interface GunArt {
  w: number;
  h: number;
  grip: Vec;
  fore: Vec;
  muzzle: Vec;
  port: Vec;
}

export const GUN_ART: Record<string, GunArt> = {
  pistol: { w: 17, h: 13, grip: { x: 5, y: 8 }, fore: { x: 8, y: 8 }, muzzle: { x: 17, y: 3 }, port: { x: 8, y: 3 } },
  smg: { w: 31, h: 14, grip: { x: 9, y: 8 }, fore: { x: 15, y: 7 }, muzzle: { x: 28, y: 4 }, port: { x: 14, y: 3 } },
  shotgun: { w: 35, h: 10, grip: { x: 11, y: 5 }, fore: { x: 16, y: 6 }, muzzle: { x: 33, y: 3 }, port: { x: 9, y: 3 } },
  boomstick: { w: 32, h: 10, grip: { x: 9, y: 7 }, fore: { x: 13, y: 7 }, muzzle: { x: 32, y: 4 }, port: { x: 13, y: 3 } },
  laserbeamer: { w: 32, h: 10, grip: { x: 7, y: 6 }, fore: { x: 12, y: 6 }, muzzle: { x: 30, y: 3 }, port: { x: 11, y: 2 } },
  mrfreeze: { w: 32, h: 10, grip: { x: 11, y: 7 }, fore: { x: 16, y: 7 }, muzzle: { x: 29, y: 4 }, port: { x: 13, y: 2 } },
  flamethrower: { w: 31, h: 10, grip: { x: 10, y: 7 }, fore: { x: 15, y: 6 }, muzzle: { x: 30, y: 3 }, port: { x: 11, y: 2 } },
  m4: { w: 35, h: 10, grip: { x: 11, y: 7 }, fore: { x: 16, y: 7 }, muzzle: { x: 32, y: 3 }, port: { x: 16, y: 3 } },
};

/** The gun is drawn at the same pixel size as the people. */
export const GUN_SCALE = PEOPLE_SCALE;

/**
 * The survivor sheet has no arms. Two are drawn from the shoulders to the gun. For each facing: the shoulders in
 * the 64 px frame (one point from the side, left then right on screen otherwise) and the hand on the grip.
 * The other hand goes to the gun's fore point, so both stay on it as it turns. `foreshorten` is how much of its length
 * an arm shows.
 */
const RIG: Record<Facing, { shoulders: Vec[]; hand: Vec; foreshorten: number }> = {
  right: { shoulders: [{ x: 33, y: 36 }], hand: { x: 43, y: 41 }, foreshorten: 1 },
  left: { shoulders: [{ x: 31, y: 36 }], hand: { x: 21, y: 41 }, foreshorten: 1 },
  // Facing the camera the arms come toward it, so they are drawn shorter.
  down: { shoulders: [{ x: 25, y: 37 }, { x: 39, y: 37 }], hand: { x: 32, y: 40 }, foreshorten: 0.62 },
  up: { shoulders: [{ x: 25, y: 36 }, { x: 39, y: 36 }], hand: { x: 32, y: 19 }, foreshorten: 1 },
};

const bodyPoint = (point: Vec): Vec => ({ x: (point.x - FRAME * BODY_ORIGIN.x) * PEOPLE_SCALE, y: (point.y - FRAME * BODY_ORIGIN.y) * PEOPLE_SCALE });

/** Where the hand that holds the grip is, relative to the body's middle, in world units. */
export function handAt(aim: number): Vec {
  return bodyPoint(RIG[facingFor(aim)].hand);
}

/** Arm piece sizes in art pixels: the upper arm's pivot to the elbow, and the elbow's pivot to the middle of the fist. */
export const ARM_ART = { upper: 8.5, fore: 7 };

export interface ArmPose {
  /** Radians to turn the upper arm and the forearm, which are drawn pointing straight down. */
  upperAngle: number;
  foreAngle: number;
  /** How much of its length each piece shows: less when the arm points at the camera. */
  scale: number;
  /** The longest the arm reaches at that scale, in world units. */
  reach: number;
  shoulder: Vec;
  elbow: Vec;
  hand: Vec;
  /** How much longer than drawn the pieces are when the hand is further than the arm reaches. */
  stretch: number;
}

/** Two-bone arm from a shoulder to a hand. `bend` picks which side of the line the elbow falls on. */
export function solveArm(shoulder: Vec, hand: Vec, bend: 1 | -1, scale = 1): ArmPose {
  const upper = ARM_ART.upper * PEOPLE_SCALE * scale;
  const fore = ARM_ART.fore * PEOPLE_SCALE * scale;
  const dx = hand.x - shoulder.x;
  const dy = hand.y - shoulder.y;
  const reach = Math.max(Math.hypot(dx, dy), 1e-6);
  const ux = dx / reach;
  const uy = dy / reach;
  const stretch = Math.max(1, reach / (upper + fore));
  const along = reach > upper + fore ? upper * stretch : (reach * reach + upper * upper - fore * fore) / (2 * reach);
  const out = reach > upper + fore ? 0 : Math.sqrt(Math.max(0, upper * upper - along * along));
  const elbow = { x: shoulder.x + ux * along - uy * bend * out, y: shoulder.y + uy * along + ux * bend * out };
  const down = Math.PI / 2;
  return {
    upperAngle: Math.atan2(elbow.y - shoulder.y, elbow.x - shoulder.x) - down,
    foreAngle: Math.atan2(hand.y - elbow.y, hand.x - elbow.x) - down,
    scale,
    reach: upper + fore,
    shoulder,
    elbow,
    hand,
    stretch,
  };
}

export interface HeldArms {
  /** The arm on the grip and the arm on the other hold. */
  rear: ArmPose;
  front: ArmPose;
  /** Seen from the side, the front arm is on the far side of the body and is drawn behind it. */
  frontBehind: boolean;
  /** Facing away, the body hides the gun and both hands. */
  allBehind: boolean;
}

/** Rows of the frame down to the neck. Facing away, the head is drawn again over the arms. */
export const HEAD_ROWS = 32;

/** Facing away, the hands are out of sight behind the head. These only let the elbows show at its sides. */
const HIDDEN_HANDS: Vec[] = [{ x: 29, y: 25 }, { x: 35, y: 25 }];

/** True when the survivor faces away and the body hides the gun. */
export const gunHidden = (aim: number): boolean => facingFor(aim) === "up";

/** Both arms, for a rear hand at `rear` and a front hand at `front` (relative to the body's middle, in world units). */
export function armsAt(aim: number, rear: Vec, front: Vec): HeldArms {
  const facing = facingFor(aim);
  const { foreshorten } = RIG[facing];
  const shoulders = RIG[facing].shoulders.map(bodyPoint);
  if (shoulders.length === 1) {
    const bend = facing === "right" ? 1 : -1;
    return { rear: solveArm(shoulders[0], rear, bend, foreshorten), front: solveArm(shoulders[0], front, bend, foreshorten), frontBehind: true, allBehind: false };
  }
  if (gunHidden(aim)) {
    const hands = HIDDEN_HANDS.map(bodyPoint);
    return { rear: solveArm(shoulders[0], hands[0], -1, foreshorten), front: solveArm(shoulders[1], hands[1], 1, foreshorten), frontBehind: false, allBehind: true };
  }
  // Seen from the front, the front hand is on the side the gun points to.
  const toRight = Math.cos(aim) >= 0;
  const frontShoulder = shoulders[toRight ? 1 : 0];
  const rearShoulder = shoulders[toRight ? 0 : 1];
  const bendOf = (shoulder: Vec): 1 | -1 => (shoulder.x > 0 ? 1 : -1);
  return { rear: solveArm(rearShoulder, rear, bendOf(rearShoulder), foreshorten), front: solveArm(frontShoulder, front, bendOf(frontShoulder), foreshorten), frontBehind: false, allBehind: false };
}

/** How much shorter a gun pointing at the camera or away from it is drawn than one pointing sideways. */
export const GUN_FORESHORTEN = 0.45;

/** How the gun is drawn for a rotation on the ground: its angle on screen and how much of its length shows. */
export function gunProjection(rotation: number): { angle: number; length: number } {
  const across = Math.cos(rotation);
  const toward = Math.sin(rotation) * GUN_FORESHORTEN;
  return { angle: Math.atan2(toward, across), length: Math.hypot(across, toward) };
}

/**
 * Where a pixel of the drawn gun is in the world, for a gun held at `hand` and turned to `rotation`. A gun
 * facing left is drawn flipped, so what is above the grip stays above it.
 */
export function gunPointAt(hand: Vec, rotation: number, flipped: boolean, id: string, pixel: Vec): Vec {
  const art = GUN_ART[id] ?? GUN_ART.pistol;
  const { angle, length } = gunProjection(rotation);
  const reach = (pixel.x - art.grip.x) * GUN_SCALE * length;
  const lift = (pixel.y - art.grip.y) * GUN_SCALE * (flipped ? -1 : 1);
  return {
    x: hand.x + Math.cos(angle) * reach - Math.sin(angle) * lift,
    y: hand.y + Math.sin(angle) * reach + Math.cos(angle) * lift,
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

/** The most an arm is drawn longer than its art. The gun slides toward the shoulder rather than stretch an arm further. */
export const MAX_STRETCH = 1.08;

export interface Hold {
  /** The hand on the grip, relative to the body's middle, in world units. */
  hand: Vec;
  /** The gun's turn on the ground: the aim, lifted or lowered by the pose. */
  rotation: number;
  arms: HeldArms;
}

/**
 * Where the gun is and where both arms are for an aim and a hold pose. The hand is pulled back by a kick and lowered
 * by a reload. If that would stretch an arm past `MAX_STRETCH`, the gun and both hands move together toward it.
 * With the knife out the front hand goes just ahead of the other.
 */
export function holdAt(aim: number, gunId: string, pose: HoldPose, knife = false): Hold {
  const art = GUN_ART[gunId] ?? GUN_ART.pistol;
  const flipped = Math.cos(aim) < 0;
  const held = handAt(aim);
  let hand = { x: held.x - Math.cos(aim) * pose.back, y: held.y - Math.sin(aim) * pose.back + pose.drop };
  const rotation = aim + pose.raise * (flipped ? 1 : -1) * (0.4 + 0.6 * Math.abs(Math.cos(aim)));
  const frontOf = (at: Vec): Vec => (knife ? { x: at.x + Math.cos(aim) * 4, y: at.y + Math.sin(aim) * 4 } : gunPointAt(at, rotation, flipped, gunId, art.fore));
  let arms = armsAt(aim, hand, frontOf(hand));
  for (let pass = 0; pass < 3 && !arms.allBehind; pass += 1) {
    const over = (arm: ArmPose) => Math.hypot(arm.hand.x - arm.shoulder.x, arm.hand.y - arm.shoulder.y) - arm.reach * MAX_STRETCH;
    const worst = over(arms.front) > over(arms.rear) ? arms.front : arms.rear;
    const dx = worst.shoulder.x - worst.hand.x;
    const dy = worst.shoulder.y - worst.hand.y;
    const far = Math.hypot(dx, dy);
    if (over(worst) <= 0) break;
    const slide = over(worst) / far;
    hand = { x: hand.x + dx * slide, y: hand.y + dy * slide };
    arms = armsAt(aim, hand, frontOf(hand));
  }
  return { hand, rotation, arms };
}
