import type Phaser from "phaser";

/**
 * The little loops that make a place feel lived in: a fire in the grate, steam off a pot, the checkout belt, gulls
 * on the harbour wall, butterflies over the grass. Each area's `anims` atlas (written by
 * art/stackacres-td/limezu/anims.py) carries its frames plus an `anims` list saying where each loop sits. None of
 * them block or take taps; they only play.
 */
export interface AmbientAnim {
  frames: string[];
  /** Where its anchor sits, in map units, and the anchor's offset into the picture. */
  x: number;
  y: number;
  ax: number;
  ay: number;
  /** How long each frame shows. */
  ms: number;
  /** Sort depth; the anchor's y when left out. */
  depth?: number;
  /** Lies on the floor under everyone (a belt, ripples). */
  flat?: boolean;
  /** A slow wander around the anchor, for things that fly: how far each way, and how long one loop takes. */
  drift?: { x: number; y: number; ms: number };
  /** A drive along a street: it covers (x, y) over `ms`, then is out of sight for `rest` before the next run. */
  travel?: { x: number; y: number; ms: number; rest: number };
  /** Only shown between these hours (a fire lit in the evening). */
  hours?: [number, number];
}

interface Playing {
  spec: AmbientAnim;
  sprite: Phaser.GameObjects.Image;
  /** Starts each copy of the same loop at its own point, so a row of candles doesn't flicker in step. */
  phase: number;
}

/** Whether `hour` falls in a span that may wrap midnight, like 17 to 7. */
export function inHours(hour: number, [from, to]: [number, number]): boolean {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
}

/** A steady per-spot offset in [0, 1), so the same scene always starts the same way. */
export function spotPhase(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

/** Which frame of a loop shows at `time`. */
export function frameAt(spec: Pick<AmbientAnim, "frames" | "ms">, time: number, phase: number): number {
  const length = spec.frames.length;
  return Math.floor(time / spec.ms + phase * length) % length;
}

/** How far along its run a travelling loop is at `time`, 0 to 1, or null while it is out of sight between runs. */
export function travelAt(travel: NonNullable<AmbientAnim["travel"]>, time: number, phase: number): number | null {
  const cycle = travel.ms + travel.rest;
  const at = (((time + phase * cycle) % cycle) + cycle) % cycle;
  return at < travel.ms ? at / travel.ms : null;
}

/** How long each of a struck tree's shake frames shows. */
const SHAKE_FRAME_MS = 70;

export class AmbientAnims {
  private playing: Playing[] = [];
  /** A tree picture's props-sheet frame to the pack's shake frames for it, drawn on the same canvas. */
  private shakes = new Map<string, string[]>();
  private key = "";

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
  ) {}

  /** Lays out the area's loops. The previous area's sprites go with the scene's layer, so this only forgets them. */
  build(area: string): void {
    this.playing = [];
    this.shakes.clear();
    const key = `anims:${area}`;
    this.key = key;
    if (!this.scene.textures.exists(key)) return;
    const data = this.scene.textures.get(key).customData as { anims?: AmbientAnim[]; shakes?: Record<string, string[]> };
    for (const [frame, frames] of Object.entries(data.shakes ?? {})) this.shakes.set(frame, frames);
    const specs = data.anims ?? [];
    for (const spec of specs) {
      const sprite = this.keep(
        this.scene.add
          .image(spec.x - spec.ax, spec.y - spec.ay, key, spec.frames[0])
          .setOrigin(0, 0)
          .setDepth(spec.flat ? -4 : (spec.depth ?? spec.y)),
      );
      this.playing.push({ spec, sprite, phase: spotPhase(spec.x, spec.y) });
    }
  }

  /**
   * A struck tree runs the pack's own shake once: its trunk picture shows the whole shaking tree while its crown
   * (drawn apart so the farmer can walk behind it) hides, then both go back. False when this tree has no shake.
   */
  shake(image: Phaser.GameObjects.Image, propFrame: string, crown?: Phaser.GameObjects.Image): boolean {
    const frames = this.shakes.get(propFrame);
    if (!frames) return false;
    const texture = image.texture.key;
    crown?.setVisible(false);
    frames.forEach((frame, i) => {
      this.scene.time.delayedCall(i * SHAKE_FRAME_MS, () => {
        if (image.active) image.setTexture(this.key, frame);
      });
    });
    this.scene.time.delayedCall(frames.length * SHAKE_FRAME_MS, () => {
      if (image.active) image.setTexture(texture, propFrame);
      if (crown?.active) crown.setVisible(true);
    });
    return true;
  }

  /** Steps every loop. With reduced motion they hold their first frame and stay put. */
  update(time: number, hour: number, reducedMotion: boolean): void {
    for (const { spec, sprite, phase } of this.playing) {
      const inTime = !spec.hours || inHours(hour, spec.hours);
      // With reduced motion a driver stays parked out of sight rather than sliding about.
      const run = spec.travel ? (reducedMotion ? null : travelAt(spec.travel, time, phase)) : 0;
      sprite.setVisible(inTime && run !== null);
      if (reducedMotion) continue;
      sprite.setFrame(spec.frames[frameAt(spec, time, phase)]);
      if (spec.travel && run !== null) {
        sprite.setPosition(Math.round(spec.x - spec.ax + spec.travel.x * run), Math.round(spec.y - spec.ay + spec.travel.y * run));
      }
      if (spec.drift) {
        const t = (time / spec.drift.ms + phase) * Math.PI * 2;
        sprite.setPosition(
          Math.round(spec.x - spec.ax + Math.sin(t) * spec.drift.x),
          Math.round(spec.y - spec.ay + Math.sin(t * 2) * spec.drift.y),
        );
      }
    }
  }
}
