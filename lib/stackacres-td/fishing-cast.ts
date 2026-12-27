/**
 * The cast: everything between tapping the dock and the gauge coming up.
 *
 * Pure and renderer-free, the same split ./movement.ts and ./camera.ts keep
 * against the scene -- every number and every frame name a beat needs comes
 * out of this file, and components/arcade/stackacres-td/scene.ts owns only
 * GameObjects, tweens and timers.
 *
 * WHERE THE SKILL IS. lib/stackacres/fishing-gauge.ts is the part that can be
 * missed; this is the part that sets it up, and there is nothing to fail here.
 * It replaced the drag-the-rod-out-of-a-shaking-circle overlay, which asked
 * for a gesture before the fight and then a second, opposite gesture to end
 * it. One tap now starts the whole thing and the farmer acts it out on the
 * dock, so the only skill left in a cast is the gauge's own.
 *
 * FRAMES ARE THE PACK'S OWN FISHING SET. The LimeZu farmer has a row each for
 * the throw, waiting on the float, pulling with a fish on, and bringing it in:
 * `throw_`, `wait_`, `pull_` and `caught_` on the farmer's sheet. Where each one
 * starts and where the rod ends on every frame come from ./fishing-rig.json,
 * which the exporter writes with the sheet (art/stackacres-td/limezu/characters.py).
 * The art has no line; the scene draws it from the rod tip (./fishing-line.ts).
 * A landed fish is its own art and pose (./fish-catch.ts).
 *
 * The RNG is a parameter, same reason `pickCaughtFish` takes one: a test
 * hands it a fixed sequence instead of patching Math.random.
 */

import rig from "./fishing-rig.json";

/** Which way the farmer faces to cast. Sideways reads best; north shows the rod standing up and the
 *  line running away from him. South draws the rod pointing at the camera, down his chest, so the line
 *  starts at the foot of it. */
export type CastSide = "left" | "right" | "up" | "down";

/** Every way a cast can go, in the order a tie between two shores is settled. */
export const CAST_SIDES: readonly CastSide[] = ["left", "right", "up", "down"];

/** `landing` waits on the server to say which fish it was, and `show` is him
 *  holding it up (./fish-catch.ts). */
export type CastPhase = "aim" | "cast" | "nibble" | "tension" | "landing" | "show" | "reel" | "snap";

/** The pack's four fishing animations. */
export type RodBeat = keyof typeof rig;

/** The throw's first three frames have the rod back over his shoulder; on the fourth it is up and clear of him. */
export const ROD_UP_FRAME = 3;
/** The throw plays from here: a short swing back, then the throw. */
export const SWING_FROM_FRAME = 1;
/**
 * One round of the fight, as [row, frame]: the rod out while he winds, then two heaves back. The pack's pull alone,
 * looped, leaves the rod standing across his face for as long as the gauge is up.
 */
export const FIGHT: readonly (readonly [RodBeat, number])[] = [
  ["wait", 0], ["wait", 1], ["wait", 2], ["wait", 3], ["pull", 0], ["pull", 1], ["pull", 0], ["pull", 1],
];
/** The catch's first five frames bring the line in; on the rest he stands with it in. */
export const BRING_IN_FRAMES = 5;

/** Milliseconds per frame of the swing. */
export const CAST_FRAME_MS = 65;
/** How slowly he shifts while he waits on the float. */
export const REST_FRAME_MS = 170;
/** Milliseconds per frame of the fight. */
export const TENSION_FRAME_MS = 110;
/** The line coming in, and the recoil of a snapped one. */
export const REEL_FRAME_MS = 90;
export const SNAP_MS = 260;

/** How long a line sits quiet before something takes it. Short enough that
 *  the wait reads as suspense rather than as the game having stopped. */
export const NIBBLE_MIN_MS = 1500;
export const NIBBLE_MAX_MS = 3500;

/** How far north of his feet the float sits on the water, level with the dock's edge. */
export const FLOAT_DY = -2;
/** How far the bobber rides up and down while nothing is biting. */
export const BOBBER_BOB_PX = 1.5;
export const BOBBER_BOB_MS = 900;

/** How hard the bite shakes the view, in map pixels, and for how long. */
export const BITE_SHAKE_PX = 2;
export const BITE_SHAKE_MS = 220;

export interface CastAnim {
  readonly key: string;
  /** Frame indices in the rig's sheet, in play order. */
  readonly frames: readonly number[];
  readonly frameMs: number;
  /** -1 loops; 0 plays once. */
  readonly repeat: number;
  /** Ping-pong rather than restart, for the twitch. */
  readonly yoyo: boolean;
}

function range(from: number, to: number): number[] {
  const frames: number[] = [];
  for (let f = from; f <= to; f++) frames.push(f);
  return frames;
}

/**
 * Every animation the cast plays, for both sides, ready to hand to
 * `this.anims.create`. Registered once when the scene boots rather than built
 * per cast: an animation is a shared, keyed thing in Phaser, and re-creating
 * one mid-play is what makes a sprite blank for a frame.
 */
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

/** The beats of a cast that have an animation. */
export type CastBeat = "cast" | "nibble" | "tension" | "reel";

export function castAnimKey(beat: CastBeat, side: CastSide): string {
  return `${beat}_${side}`;
}

/** The frame the rod sits out on, held when a line snaps and through the wait when motion is turned down. */
export function rodOutFrame(side: CastSide): string {
  return String(rig.wait[side].from);
}

/** How long this cast waits before something takes it. */
export function rollNibbleMs(random: () => number = Math.random): number {
  return NIBBLE_MIN_MS + random() * (NIBBLE_MAX_MS - NIBBLE_MIN_MS);
}

/**
 * Which way he turns to cast: away from the water is wrong however he walked
 * up, so the side is read off where the water actually is rather than off the
 * heading that got him there.
 */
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
export function besideBoats(area: string, spot: { x: number; y: number }): { x: number; y: number } {
  const boat = MOORED[area]?.find((b) => spot.x > b.left && spot.x < b.right && spot.y > b.top && spot.y < b.bottom);
  return boat ? { x: spot.x, y: boat.bottom } : spot;
}

/** Where the float lands, `reach` map pixels out on the side he cast to (`castReach`). */
export function bobberSpot(stand: { x: number; y: number }, side: CastSide, reach: number): { x: number; y: number } {
  if (side === "up" || side === "down") return { x: stand.x, y: stand.y + FLOAT_DY + (side === "up" ? -reach : reach) };
  return { x: stand.x + (side === "left" ? -reach : reach), y: stand.y + FLOAT_DY };
}

/**
 * Which phases a tap or a Use press may back out of. Once the gauge is up the
 * fight owns the screen, and a reel or a snap is already over.
 *
 * Walking, the stick and the belt stay refused for every phase, the fight
 * included. The gauge binds the canvas itself in the capture phase, so a
 * press meant for it never reaches the map (see fishing-gauge-scene.ts's
 * header) -- but the thumb stick and the Use key are their own DOM elements
 * beside the canvas, and nothing about the gauge stops those.
 */
export function isCancellable(phase: CastPhase): boolean {
  return phase === "cast" || phase === "nibble";
}

/** How much of the top of the screen the HUD bar covers, in CSS pixels. */
export const CAST_HUD_CSS = 76;

/** From his feet up to the top of "+1 Trout" over a fish he holds up (./fish-catch.ts). */
export const CAST_SHOWN_ABOVE_FEET = 64;

/**
 * How far above the map's top edge the camera may go while he fishes.
 *
 * The dock runs almost to the top of the Homestead, so a camera held to the
 * map puts him, the fish over his head and its caption under the HUD bar, or
 * off the screen altogether. This is just enough room for all three to sit
 * below the bar; the scene fills it with a mirror of the lake.
 */
export function castHeadroom(feetY: number, hudArtPx: number): number {
  return Math.max(0, hudArtPx + CAST_SHOWN_ABOVE_FEET - feetY);
}

/** Where the rod ends on one frame of a fishing animation, from his feet. The same for everyone who fishes. */
export function rodTipOn(beat: RodBeat, side: CastSide, index: number): { x: number; y: number } {
  return rig[beat][side].tips[index];
}

/** Where the rod ends on each of the farmer's fishing frames, by frame name: where the drawn rod stops and the line picks up. */
export const ROD_TIP: Readonly<Record<string, { x: number; y: number }>> = Object.fromEntries(
  Object.values(rig).flatMap((beat) => Object.values(beat).flatMap(({ from, tips }) => tips.map((tip, i) => [String(from + i), tip]))),
);

/** The frame he holds while the power bar charges: rod up, ready to throw. Facing us that frame points it at the camera, so he holds it back instead. */
export function aimFrame(side: CastSide): string {
  return String(rig.throw[side].from + (side === "down" ? 0 : ROD_UP_FRAME));
}

/** One sweep of the power bar, empty to full. Stardew's is 0.001 per ms, a second each way. */
export const CAST_SWEEP_MS = 1000;

/** The power bar `heldMs` into a charge: up to full, back down to empty, and round again. */
export function castPowerAt(heldMs: number): number {
  const t = Math.max(0, heldMs) / CAST_SWEEP_MS;
  const phase = t % 2;
  return phase <= 1 ? phase : 2 - phase;
}

/** How far out the float lands, in map pixels from where he stands: 1.5 tiles on the weakest cast to 5.5 on a full one. */
export const CAST_MIN_REACH = 24;
export const CAST_MAX_REACH = 88;

export function castReach(power: number): number {
  return CAST_MIN_REACH + (CAST_MAX_REACH - CAST_MIN_REACH) * Math.min(1, Math.max(0, power));
}

/** The frame of the swing the float leaves the rod on: the rod just out in front. */
export const CAST_RELEASE_FRAME = 4;

/** The float's throw: gravity (Stardew's 0.005 px/ms² over four for our tiles) and how high it arcs. */
export const CAST_GRAVITY = 0.00125;
export function castApex(reach: number): number {
  return 10 + reach * 0.25;
}

/** How long a line takes to reel back in when he backs out, and how long a snapped one hangs before he has himself back. */
export const REEL_IN_MS = 360;
