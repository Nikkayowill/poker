import type Phaser from "phaser";
import { cullScenery, inView, type CityView } from "./city-view";

/**
 * The little loops that make a place feel lived in: a fire in the grate, steam off a pot, the checkout belt, gulls
 * on the harbour wall, butterflies over the grass. Each area's `anims` atlas (written by
 * art/stackacres-td/limezu/anims.py) carries its frames plus an `anims` list saying where each loop sits. None of
 * them block or take taps; they only play.
 */
export interface AmbientAnim {
  frames: string[];
  /** Use the existing prop so silhouettes, collision and see-through stay aligned. */
  replaces?: string;
  /** Car colour slot on the civic loop, or a crossing light sharing its clock. */
  traffic?: number;
  signal?: boolean;
  clock?: "hours" | "minutes";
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
  /** Only shown between these hours (a fire lit in the evening). */
  hours?: [number, number];
  /** Holds its first frame until something calls `AmbientAnims.trigger` with this name (a punching bag swings while someone hits it). */
  trigger?: string;
}

interface Playing {
  spec: AmbientAnim;
  sprite: Phaser.GameObjects.Image;
  /** Starts each copy of the same loop at its own point, so a row of candles doesn't flicker in step. */
  phase: number;
  /** For a triggered loop: when it was set going, and until when it plays. */
  startedAt: number;
  until: number;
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

/** Twelve detents per dial. Keep reading farm time even with motion disabled. */
export function clockFrame(hand: "hours" | "minutes", hour: number): number {
  return Math.floor(hour * (hand === "hours" ? 1 : 12)) % 12;
}

// One visitor at a time. Slow to the red at the fire station, turn in front
// of the gym, then merge back onto the country road. Positions are wheel centres.
const VISIT_MS = 24000;
function civicCar(sprite: Phaser.GameObjects.Image, spec: AmbientAnim, time: number, hour: number,
                  reduced: boolean, view?: CityView) {
  const t = (time % VISIT_MS) / 1000;
  if (reduced || hour < 8 || hour >= 17.5 || Math.floor(time / VISIT_MS) % 3 !== spec.traffic || t >= 19) {
    if (sprite.visible) sprite.setVisible(false);
    return;
  }
  let x: number;
  let y = 388;
  let frame = 0;
  if (t < 5) {
    // Linear approach, easing the last second into a two-second stop.
    x = t < 2 ? 1766 - 96 * t : 1526 + 48 * Math.max(0, 3 - t) ** 2;
  } else if (t < 10) {
    x = t < 6 ? 1526 - 40 * (t - 5) ** 2 : 1486 - 80 * (t - 6);
  } else if (t < 11.6) {
    const angle = (t - 10) * Math.PI / 1.6;
    x = 1166 - 38 * Math.sin(angle);
    y = 408 - 20 * Math.cos(angle);
    frame = Math.round(6 * angle / Math.PI);
  } else {
    x = 1166 + (t - 11.6) * 82;
    y = 428 - Math.min(36, Math.max(0, (x - 1570) * .36));
    frame = 6;
  }
  const left = Math.round(x - sprite.width / 2);
  const top = Math.round(y - sprite.height / 2 - 5);
  const visible = !view || inView(view, left, top, sprite.width, sprite.height);
  if (sprite.visible !== visible) sprite.setVisible(visible);
  if (!visible) return;
  if (sprite.frame.name !== spec.frames[frame]) sprite.setFrame(spec.frames[frame]);
  if (sprite.x !== left || sprite.y !== top) sprite.setPosition(left, top);
  const depth = Math.round(y + 12);
  if (sprite.depth !== depth) sprite.setDepth(depth);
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
  build(area: string, props: readonly {
    spec: { frame: string; x: number; y: number };
    image: Phaser.GameObjects.Image;
    extras?: Phaser.GameObjects.Image[];
    strips?: readonly { x0: number; x1: number }[];
  }[] = []): void {
    this.playing = [];
    this.shakes.clear();
    const key = `anims:${area}`;
    this.key = key;
    if (!this.scene.textures.exists(key)) return;
    const data = this.scene.textures.get(key).customData as { anims?: AmbientAnim[]; shakes?: Record<string, string[]> };
    for (const [frame, frames] of Object.entries(data.shakes ?? {})) this.shakes.set(frame, frames);
    const specs = data.anims ?? [];
    for (const spec of specs) {
      const original = spec.replaces && props.find(({ spec: p }) =>
        p.frame === spec.replaces && p.x === spec.x && p.y === spec.y);
      const phase = spotPhase(spec.x, spec.y);
      if (original) {
        // Tall landmarks are split into crops for depth sorting. Animate every
        // strip in phase, keeping its depth and adjusting for the new trim.
        const parts = [original.image, ...(original.extras ?? [])];
        parts.forEach((sprite, i) => {
          sprite.setTexture(key, spec.frames[0]).setPosition(spec.x - spec.ax, spec.y - spec.ay);
          const strip = original.strips?.[i];
          if (strip) sprite.setCrop(strip.x0 - sprite.x, 0, strip.x1 - strip.x0, sprite.height);
          this.playing.push({ spec, sprite, phase, startedAt: 0, until: 0 });
        });
        continue;
      }
      const sprite = this.keep(
        this.scene.add
          .image(spec.x - spec.ax, spec.y - spec.ay, key, spec.frames[0])
          .setOrigin(0, 0)
          .setDepth(spec.flat ? -4 : (spec.depth ?? spec.y)),
      );
      if (area === "city") cullScenery(sprite);
      if (spec.traffic !== undefined || spec.hours) sprite.setVisible(false);
      this.playing.push({ spec, sprite, phase, startedAt: 0, until: 0 });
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

  /** Sets every loop waiting on `name` going for `ms`, from its first frame. */
  trigger(name: string, time: number, ms: number): void {
    for (const each of this.playing) {
      if (each.spec.trigger !== name) continue;
      each.startedAt = time;
      each.until = time + ms;
    }
  }

  /** Steps every loop. With reduced motion they hold their first frame and stay put. */
  update(time: number, hour: number, reducedMotion: boolean, view?: CityView): void {
    for (const playing of this.playing) {
      const { spec, sprite, phase } = playing;
      if (spec.traffic !== undefined) {
        civicCar(sprite, spec, time, hour, reducedMotion, view);
        continue;
      }
      const visible = spec.hours ? inHours(hour, spec.hours) : sprite.visible;
      if (sprite.visible !== visible) sprite.setVisible(visible);
      if (!visible) continue;
      const dx = spec.drift?.x ?? 0;
      const dy = spec.drift?.y ?? 0;
      if (view && !inView(view, spec.x - spec.ax - dx, spec.y - spec.ay - dy,
                          sprite.width + dx * 2, sprite.height + dy * 2)) continue;
      let index = 0;
      if (spec.clock) {
        index = clockFrame(spec.clock, hour);
      } else if (!reducedMotion) {
        if (spec.trigger) {
          if (time < playing.until) index = frameAt(spec, time - playing.startedAt, 0);
        } else if (spec.signal) {
          const ms = time % VISIT_MS;
          index = ms < 5000 || ms >= 20500 ? 0 : ms >= 19000 ? 1 : 2;
        } else {
          index = frameAt(spec, time, phase);
        }
      }
      if (sprite.frame.name !== spec.frames[index]) sprite.setFrame(spec.frames[index]);
      if (reducedMotion) {
        if (spec.drift) sprite.setPosition(spec.x - spec.ax, spec.y - spec.ay);
        continue;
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
