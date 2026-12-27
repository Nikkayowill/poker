/** The cast: everything between tapping the dock and the gauge coming up. */

import rig from "./fishing-rig.json";

export type CastSide = "left" | "right" | "up" | "down";

export const CAST_SIDES: readonly CastSide[] = ["left", "right", "up", "down"];

export type CastPhase = "aim" | "cast" | "nibble" | "tension" | "landing" | "show" | "reel" | "snap";

export type RodBeat = keyof typeof rig;

const ROD_UP_FRAME = 3;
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
    anims.push({ key: castAnimKey("cast", side), frames: frames("throw", SWING_FROM_FRAME), frameMs: CAST_FRAME_MS, repeat: 0, yoyo: false });
    anims.push({ key: castAnimKey("nibble", side), frames: frames("wait"), frameMs: REST_FRAME_MS, repeat: -1, yoyo: false });
    anims.push({ key: castAnimKey("tension", side), frames: FIGHT.map(([beat, i]) => rig[beat][side].from + i), frameMs: TENSION_FRAME_MS, repeat: -1, yoyo: false });
    anims.push({ key: castAnimKey("reel", side), frames: frames("caught", 0, BRING_IN_FRAMES - 1), frameMs: REEL_FRAME_MS, repeat: 0, yoyo: false });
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

/** The same spot, or the water just below the boat it would have landed in. */
export function besideBoats(area: string, spot: { x: number; y: number }, clearance = 0): { x: number; y: number } {
  const boat = MOORED[area]?.find((b) => spot.x > b.left - clearance && spot.x < b.right + clearance && spot.y > b.top - clearance && spot.y < b.bottom + clearance);
  return boat ? { x: spot.x, y: boat.bottom + clearance } : spot;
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

export const ROD_TIP: Readonly<Record<string, { x: number; y: number }>> = Object.fromEntries(
  Object.values(rig).flatMap((beat) => Object.values(beat).flatMap(({ from, tips }) => tips.map((tip, i) => [String(from + i), tip]))),
);

export function aimFrame(side: CastSide): string {
  return String(rig.throw[side].from + (side === "down" ? 0 : ROD_UP_FRAME));
}

export const CAST_SWEEP_MS = 1000;

export function castPowerAt(heldMs: number): number {
  const t = Math.max(0, heldMs) / CAST_SWEEP_MS;
  const phase = t % 2;
  return phase <= 1 ? phase : 2 - phase;
}

export const CAST_MIN_REACH = 24;
export const CAST_MAX_REACH = 88;

export function castReach(power: number): number {
  return CAST_MIN_REACH + (CAST_MAX_REACH - CAST_MIN_REACH) * Math.min(1, Math.max(0, power));
}

export const CAST_RELEASE_FRAME = 4;

export const CAST_GRAVITY = 0.00125;
export function castApex(reach: number): number {
  return 10 + reach * 0.25;
}

export const REEL_IN_MS = 360;

/** The net leaves the farmer's hands bundled and spreads flat as the weights fly out. */
export function netSpread(progress: number): { x: number; y: number } {
  const open = Math.min(1, Math.max(0, progress));
  return { x: 0.3 + 0.7 * open, y: 0.6 + 0.4 * open };
}

export function netHand(stand: { x: number; y: number }, side: CastSide): { x: number; y: number } {
  return {
    x: stand.x + (side === "left" ? -8 : side === "right" ? 8 : 0),
    y: stand.y - (side === "up" ? 16 : side === "down" ? 7 : 10),
  };
}
