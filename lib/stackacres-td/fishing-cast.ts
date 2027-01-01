/** The cast: everything between tapping the dock and the gauge coming up. */

import rig from "./fishing-rig.json";
import lpcRodTips from "@/public/stackacres-td/wardrobe/lpc/rod-tips.json";

export type CastSide = "left" | "right" | "up" | "down";

export const CAST_SIDES: readonly CastSide[] = ["left", "right", "up", "down"];

export type CastPhase = "aim" | "cast" | "nibble" | "tension" | "landing" | "show" | "reel" | "snap";

export type RodBeat = keyof typeof rig;

const SWING_FROM_FRAME = 1;
export const FIGHT: readonly (readonly [RodBeat, number])[] = [
  ["wait", 0], ["wait", 1], ["wait", 2], ["wait", 3], ["pull", 0], ["pull", 1], ["pull", 0], ["pull", 1],
];
export const BRING_IN_FRAMES = 5;

export const CAST_FRAME_MS = 65;
export const REST_FRAME_MS = 170;
export const TENSION_FRAME_MS = 110;
const REEL_FRAME_MS = 90;
export const SNAP_MS = 260;

const NIBBLE_MIN_MS = 1500;
const NIBBLE_MAX_MS = 3500;

export const FLOAT_DY = -2;
export const BOBBER_BOB_PX = 1.5;
export const BOBBER_BOB_MS = 900;

export const BITE_DIP_PX = 4;
export const BITE_SHAKE_PX = 2;
export const BITE_SHAKE_MS = 220;

interface CastAnim {
  readonly key: string;
  readonly frames: readonly number[];
  readonly frameMs: number;
  readonly repeat: number;
  readonly yoyo: boolean;
}

function range(from: number, to: number): number[] {
  const frames: number[] = [];
  for (let f = from; f <= to; f++) frames.push(f);
  return frames;
}

export function castAnims(): CastAnim[] {
  const anims: CastAnim[] = [];
  for (const side of CAST_SIDES) {
    const frames = (beat: RodBeat, first = 0, last = rig[beat][side].tips.length - 1) => range(rig[beat][side].from + first, rig[beat][side].from + last);
    const sequence = {
      cast: frames("throw", SWING_FROM_FRAME),
      nibble: frames("wait"),
      tension: FIGHT.map(([beat, i]) => rig[beat][side].from + i),
      reel: frames("caught", 0, BRING_IN_FRAMES - 1),
    };
    anims.push({ key: castAnimKey("cast", side), frames: sequence.cast, frameMs: CAST_FRAME_MS, repeat: 0, yoyo: false });
    anims.push({ key: castAnimKey("nibble", side), frames: sequence.nibble, frameMs: REST_FRAME_MS, repeat: -1, yoyo: false });
    anims.push({ key: castAnimKey("tension", side), frames: sequence.tension, frameMs: TENSION_FRAME_MS, repeat: -1, yoyo: false });
    anims.push({ key: castAnimKey("reel", side), frames: sequence.reel, frameMs: REEL_FRAME_MS, repeat: 0, yoyo: false });
  }
  return anims;
}

type CastBeat = "cast" | "nibble" | "tension" | "reel";

export function castAnimKey(beat: CastBeat, side: CastSide): string {
  return `${beat}_${side}`;
}

export function rodOutFrame(side: CastSide): string {
  return String(rig.wait[side].from);
}

export function rollNibbleMs(random: () => number = Math.random): number {
  return NIBBLE_MIN_MS + random() * (NIBBLE_MAX_MS - NIBBLE_MIN_MS);
}

export function castSideFor(standX: number, waterX: number): CastSide {
  return waterX <= standX ? "left" : "right";
}

/** The boats moored by the fishing spots, in map px. Homestead's is painted into the ground; the City's are props. */
const MOORED: Readonly<Record<string, readonly { left: number; right: number; top: number; bottom: number }[]>> = {
  homestead: [{ left: 326, right: 384, top: 74, bottom: 106 }],
  city: [
    { left: 708, right: 764, top: 902, bottom: 936 },
    { left: 848, right: 922, top: 934, bottom: 968 },
  ],
};

export function clearOfBoats(area: string, spot: { x: number; y: number }, halfWidth: number, above: number, below: number): boolean {
  return !MOORED[area]?.some((boat) =>
    spot.x + halfWidth >= boat.left && spot.x - halfWidth <= boat.right &&
    spot.y + below >= boat.top && spot.y - above <= boat.bottom);
}

/** Where the float lands, `reach` map pixels out on the side he cast to (`castReach`). */
export function bobberSpot(stand: { x: number; y: number }, side: CastSide, reach: number): { x: number; y: number } {
  if (side === "up" || side === "down") return { x: stand.x, y: stand.y + FLOAT_DY + (side === "up" ? -reach : reach) };
  return { x: stand.x + (side === "left" ? -reach : reach), y: stand.y + FLOAT_DY };
}

export function isCancellable(phase: CastPhase): boolean {
  return phase === "cast" || phase === "nibble";
}

export const CAST_HUD_CSS = 76;

const CAST_SHOWN_ABOVE_FEET = 64;

export function castHeadroom(feetY: number, hudArtPx: number): number {
  return Math.max(0, hudArtPx + CAST_SHOWN_ABOVE_FEET - feetY);
}

export function rodTipOn(beat: RodBeat, side: CastSide, index: number): { x: number; y: number } {
  return rig[beat][side].tips[index];
}

export const ROD_TIP: Readonly<Record<string, { x: number; y: number } | undefined>> = lpcRodTips;

export function aimFrame(side: CastSide): string {
  return String(rig.throw[side].from);
}

export const CAST_SWEEP_MS = 1000;

export function castPowerAt(heldMs: number): number {
  const t = Math.max(0, heldMs) / CAST_SWEEP_MS;
  const phase = t % 2;
  return phase <= 1 ? phase : 2 - phase;
}

export const CAST_MIN_REACH = 24;
export const CAST_MAX_REACH = 88;

export function castReach(power: number, near = CAST_MIN_REACH, far = CAST_MAX_REACH): number {
  return near + (far - near) * Math.min(1, Math.max(0, power));
}

export const CAST_RELEASE_FRAME = 4;

export const CAST_GRAVITY = 0.00125;
export function castApex(reach: number): number {
  return 10 + reach * 0.25;
}

export const REEL_IN_MS = 360;

export const NET_RELEASE_FRAME = 3;

// LPC net poses in order: gather, draw back, spread the rim, release.
// The mesh spans both hands front and back. In profile it swings from
// the near hand to the outstretched hand on the water side.
const NET_POSES = {
  // [centre x, centre y, handline x, horizontal scale, vertical scale]
  up:   [[0, -11, 5, 0.65, 0.55], [0, -12, 9, 0.7, 0.5], [0, -16, 14, 0.85, 0.45], [0, -20, 13, 0.8, 0.45]],
  down: [[0, -11, 2, 0.35, 0.5], [0, -11, 9, 0.55, 0.45], [0, -16, 14, 0.85, 0.4], [0, -20, 13, 0.8, 0.4]],
  side: [[5, -11, 4, 0.35, 0.55], [-6, -12, -6, 0.4, 0.55], [-9, -16, -8, 0.45, 0.5], [12, -11, 9, 0.5, 0.5]],
} as const;

export function netPose(feet: { x: number; y: number }, side: CastSide, frame = 0) {
  const poses = side === "up" || side === "down" ? NET_POSES[side] : NET_POSES.side;
  const [x, y, grip, width, height] = poses[frame] ?? poses[0];
  const sign = side === "left" ? -1 : 1;
  return {
    centre: { x: feet.x + sign * x, y: feet.y + y },
    hand: { x: feet.x + sign * grip, y: feet.y + y },
    scale: { x: width, y: height },
  };
}

/** Start the flight at the width already held between the hands. */
export function netSpread(progress: number, start: { x: number; y: number }) {
  const open = Math.min(1, Math.max(0, progress));
  return { x: start.x + (1 - start.x) * open, y: start.y + (1 - start.y) * open };
}

export function tackleDepth(feet: number, side: CastSide, offset: number): number {
  return feet + (side === "up" ? -offset : offset);
}
