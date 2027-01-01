import type Phaser from "phaser4";
import { ownHours } from "@/lib/stackacres-td/daylight";
import type { Body } from "@/lib/stackacres-td/elbow-room";
import type { Point } from "@/lib/stackacres-td/movement";
import { DRIVE_MS, VISIT_MS, carAt, carBody, carEnds, driveOn, type Drive } from "@/lib/stackacres-td/town-car";
import { cullScenery, inView, type CityView } from "./city-view";

interface AmbientAnim {
  frames: string[];
  replaces?: string;
  traffic?: number;
  bus?: boolean;
  signal?: boolean;
  door?: "mall" | "bakery" | "gym" | "restaurant" | "postoffice" | "grocery" | "generalstore" | "elevator";
  clock?: "hours" | "minutes";
  x: number;
  y: number;
  ax: number;
  ay: number;
  ms: number;
  depth?: number;
  flat?: boolean;
  drift?: { x: number; y: number; ms: number };
  hours?: [number, number];
  trigger?: string;
  /** The kind of furniture it sits on. Its place is then measured from that piece's top left square. */
  on?: string;
}

interface Playing {
  spec: AmbientAnim;
  sprite: Phaser.GameObjects.Image;
  phase: number;
  startedAt: number;
  until: number;
  /** A car's visit to town, while it is on one. */
  drive?: Drive | null;
}

function inHours(hour: number, [from, to]: [number, number]): boolean {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
}

function spotPhase(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function frameAt(spec: Pick<AmbientAnim, "frames" | "ms">, time: number, phase: number): number {
  const length = spec.frames.length;
  return Math.floor(time / spec.ms + phase * length) % length;
}

function clockFrame(hand: "hours" | "minutes", hour: number): number {
  return Math.floor(hour * (hand === "hours" ? 1 : 12)) % 12;
}

function placeCar(sprite: Phaser.GameObjects.Image, spec: AmbientAnim, drive: Drive | null, view?: CityView): void {
  if (!drive) {
    if (sprite.visible) sprite.setVisible(false);
    return;
  }
  const { x, y, frame } = carAt(drive.ms);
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

// The coach waits in the inset bay, clear of circulating traffic.
function southbankBus(sprite: Phaser.GameObjects.Image, spec: AmbientAnim, time: number, hour: number,
                      reduced: boolean, view?: CityView) {
  const x = spec.x - spec.ax;
  const y = spec.y - spec.ay;
  const visible = hour >= 6 && hour < 22 && (!view || inView(view, x, y, sprite.width, sprite.height));
  if (sprite.visible !== visible) sprite.setVisible(visible);
  if (!visible) return;
  const elapsed = reduced ? 0 : Math.max(0, 3 - Math.abs((time % 12000) / 1000 - 6));
  const frame = Math.min(Math.floor(spec.frames.length / 2), Math.floor(elapsed * 1000 / spec.ms));
  if (sprite.frame.name !== spec.frames[frame]) sprite.setFrame(spec.frames[frame]);
}

const SHAKE_FRAME_MS = 70;

export class AmbientAnims {
  private playing: Playing[] = [];
  private shakes = new Map<string, string[]>();
  private key = "";
  private built = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
  ) {}

  build(area: string, props: readonly {
    spec: { frame: string; x: number; y: number };
    image: Phaser.GameObjects.Image;
    extras?: Phaser.GameObjects.Image[];
    strips?: readonly { x0: number; x1: number }[];
  }[] = [], furniture: readonly { kind: string; x: number; y: number }[] = []): void {
    this.playing = [];
    this.built = true;
    this.shakes.clear();
    const key = `anims:${area}`;
    this.key = key;
    if (!this.scene.textures.exists(key)) return;
    const data = this.scene.textures.get(key).customData as { anims?: AmbientAnim[]; shakes?: Record<string, string[]> };
    for (const [frame, frames] of Object.entries(data.shakes ?? {})) this.shakes.set(frame, frames);
    const specs = (data.anims ?? []).flatMap((spec) =>
      spec.on === undefined ? [spec] : furniture.filter(({ kind }) => kind === spec.on).map(({ x, y }) => ({ ...spec, x: spec.x + x, y: spec.y + y })));
    for (const spec of specs) {
      const original = spec.replaces && props.find(({ spec: p }) =>
        p.frame === spec.replaces && p.x === spec.x && p.y === spec.y);
      const phase = spotPhase(spec.x, spec.y);
      if (original) {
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
      if (spec.bus || spec.traffic !== undefined || spec.hours || spec.door) sprite.setVisible(false);
      this.playing.push({ spec, sprite, phase, startedAt: 0, until: 0 });
    }
  }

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

  trigger(name: string, time: number, ms: number): void {
    for (const each of this.playing) {
      if (each.spec.trigger !== name) continue;
      each.startedAt = time;
      each.until = time + ms;
    }
  }

  /** The cars on the road now, as things to walk round. */
  cars(): Body[] {
    return this.playing.flatMap(({ drive }) => (drive ? [carBody(drive.ms)] : []));
  }

  private drive(playing: Playing, time: number, delta: number, hour: number, onFoot: readonly Point[]): Drive | null {
    const others = this.playing.flatMap((other) => (other !== playing && other.drive ? carEnds(other.drive.ms) : []));
    if (playing.drive) {
      const drive = driveOn(playing.drive, delta, [...onFoot, ...others]);
      return drive.ms < DRIVE_MS ? drive : null;
    }
    const ms = time % VISIT_MS;
    const itsTurn = hour >= 8 && hour < 17.5 && Math.floor(time / VISIT_MS) % 3 === playing.spec.traffic;
    // Coming into town he may find one part way through its visit. After that they only ever drive in at the edge.
    if (!itsTurn || ms >= (this.built ? DRIVE_MS : 1000)) return null;
    const place = carBody(ms);
    const taken = [...onFoot, ...others].some((p) => Math.abs(p.x - place.x) < place.rx * 2 && Math.abs(p.y - place.y) < place.ry * 2);
    return taken ? null : { ms, pace: 1 };
  }

  /** `sunHour` is the hour by the light, which the season shifts: what is lit through the night goes by it, and
   *  everything else by the clock. */
  update(time: number, delta: number, hour: number, reducedMotion: boolean, onFoot: () => readonly Point[], view?: CityView,
    feet?: Point, canEnter?: (tag: NonNullable<AmbientAnim["door"]>) => boolean, sunHour = hour): void {
    for (const playing of this.playing) {
      const { spec, sprite, phase } = playing;
      if (spec.bus) {
        southbankBus(sprite, spec, time, hour, reducedMotion, view);
        continue;
      }
      if (spec.traffic !== undefined) {
        playing.drive = reducedMotion ? null : this.drive(playing, time, delta, hour, onFoot());
        placeCar(sprite, spec, playing.drive, view);
        continue;
      }
      if (spec.door) {
        // Show the original facade whenever the player leaves, goes behind
        // the building, or turns on reduced motion.
        const distance = feet && feet.y >= spec.y - 6 ? Math.hypot(feet.x - spec.x, feet.y - spec.y) : Infinity;
        const open = !reducedMotion && distance < 54 && Boolean(canEnter?.(spec.door));
        if (open !== sprite.visible) sprite.setVisible(open);
        if (open) {
          const frame = spec.frames[Math.min(spec.frames.length - 1, Math.floor((54 - distance) / 6))];
          if (sprite.frame.name !== frame) sprite.setFrame(frame);
        }
        continue;
      }
      const visible = spec.hours ? inHours(spec.hours[0] > spec.hours[1] ? sunHour : hour, ownHours(spec.hours, spec.x, spec.y)) : sprite.visible;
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
          index = ms < 9000 || ms >= 30000 ? 0 : ms >= 28500 ? 1 : 2;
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
    this.built = false;
  }
}
