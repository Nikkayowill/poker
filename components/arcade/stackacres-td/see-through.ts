import type Phaser from "phaser";
import {
  SEE_THROUGH_ALPHA,
  canHide,
  fadeStep,
  hidesFarmer,
  nearBody,
  tapPassesThrough,
  type Box,
  type Point,
} from "@/lib/stackacres-td/see-through";
import type { DepthStrip } from "@/lib/stackacres-td/building-depth";

/** A tree (trunk and crown) or a building. */
export interface SeeThroughProp {
  readonly images: readonly Phaser.GameObjects.Image[];
  readonly baseY: number;
  /** A building drawn in strips that sort apart (lib/stackacres-td/building-depth.ts): each is judged on its own
   *  depth, and the building still fades as one. */
  readonly strips?: readonly DepthStrip[];
}

/** One run of the picture and the depth it is drawn at. */
interface Zone {
  readonly box: Box;
  readonly baseY: number;
}

interface Tracked extends SeeThroughProp {
  /** Taken once; tall things only lean in the wind or shiver when chopped. */
  readonly box: Box;
  readonly zones: readonly Zone[];
  alpha: number;
  hiding: boolean;
}

/** Soft edges and shadows don't count as hiding him. */
const SOLID = 96;
/** World px of slack for the wind's lean and a chop's shiver. */
const BOX_SLACK = 3;
const CELL = 96;
const cellKey = (x: number, y: number) => Math.floor(y / CELL) * 65536 + Math.floor(x / CELL);

/** Fades whatever is hiding the farmer (lib/stackacres-td/see-through.ts). */
export class SeeThrough {
  private readonly nearby = new Map<number, Tracked[]>();
  private readonly fading = new Set<Tracked>();
  private readonly masks = new WeakMap<Phaser.Textures.Frame, Uint8Array>();
  private context?: CanvasRenderingContext2D;
  private readonly byImage = new Map<Phaser.GameObjects.Image, Tracked>();
  private lastFeet: Point | null = null;

  constructor(private readonly scene: Phaser.Scene) {}

  /** The area's props, replacing the last area's. */
  track(props: readonly SeeThroughProp[]): void {
    this.nearby.clear();
    this.fading.clear();
    this.byImage.clear();
    this.lastFeet = null;
    for (const prop of props) {
      const [first] = prop.images;
      if (!first || !canHide(Math.max(...prop.images.map((image) => image.displayHeight)))) continue;
      const bounds = prop.images.map((image) => image.getBounds());
      const x = Math.min(...bounds.map((b) => b.x)) - BOX_SLACK;
      const y = Math.min(...bounds.map((b) => b.y)) - BOX_SLACK;
      const right = Math.max(...bounds.map((b) => b.right)) + BOX_SLACK;
      const bottom = Math.max(...bounds.map((b) => b.bottom)) + BOX_SLACK;
      const box = { x, y, width: right - x, height: bottom - y };
      const zones: Zone[] = prop.strips
        ? // Exact edges, no slack: a building does not sway, and a neighbour that sorts differently must not claim his body.
          prop.strips.map((strip) => ({ box: { ...box, x: strip.x0, width: strip.x1 - strip.x0 }, baseY: strip.depth }))
        : [{ box, baseY: prop.baseY }];
      const tracked: Tracked = { ...prop, box, zones, alpha: 1, hiding: false };
      // Index by possible foot position, including the full body above it.
      for (let cy = Math.floor(y / CELL); cy <= Math.floor((bottom + 32) / CELL); cy++) {
        for (let cx = Math.floor((x - 8) / CELL); cx <= Math.floor((right + 8) / CELL); cx++) {
          const key = cellKey(cx * CELL, cy * CELL);
          const list = this.nearby.get(key);
          if (list) list.push(tracked);
          else this.nearby.set(key, [tracked]);
        }
      }
      for (const image of prop.images) this.byImage.set(image, tracked);
    }
  }

  clear(): void {
    this.track([]);
  }

  update(feet: Point, deltaMs: number, reducedMotion: boolean): void {
    const moved = !this.lastFeet || this.lastFeet.x !== feet.x || this.lastFeet.y !== feet.y;
    if (moved) {
      this.lastFeet = { x: feet.x, y: feet.y };
      // A jump to a different cell must also restore the old occluders.
      for (const prop of this.fading) prop.hiding = false;
      for (const prop of this.nearby.get(cellKey(feet.x, feet.y)) ?? []) {
        if (!prop.images[0].visible || !nearBody(prop.box, feet)) continue;
        const solid = (x: number, y: number) => prop.images.some((image) => image.visible && this.solidAt(image, x, y));
        prop.hiding = prop.zones.some((zone) => hidesFarmer(zone.baseY, zone.box, feet, solid));
        if (prop.hiding) this.fading.add(prop);
      }
    }
    for (const prop of this.fading) {
      const shown = prop.images[0].visible;
      if (!shown) prop.hiding = false;
      const target = prop.hiding ? SEE_THROUGH_ALPHA : 1;
      if (prop.alpha !== target) {
        prop.alpha = !shown || reducedMotion ? target : fadeStep(prop.alpha, target, deltaMs);
        for (const image of prop.images) image.setAlpha(prop.alpha);
      }
      if (prop.alpha === 1 && !prop.hiding) this.fading.delete(prop);
    }
  }

  /** Whether a tap at this map point should go through `image` to what is behind it. */
  passesTap(image: Phaser.GameObjects.Image, map: Point): boolean {
    const prop = this.byImage.get(image);
    return prop !== undefined && tapPassesThrough(prop.hiding, prop.baseY, map.y);
  }

  /** Wind leans are a degree or two, so the picture is read as if upright. */
  private solidAt(image: Phaser.GameObjects.Image, x: number, y: number): boolean {
    const u = (x - image.x) / image.scaleX + image.displayOriginX;
    const v = (y - image.y) / image.scaleY + image.displayOriginY;
    if (u < 0 || v < 0 || u >= image.width || v >= image.height) return false;
    const column = Math.floor(image.flipX ? image.width - 1 - u : u);
    // Phaser reads back a canvas on every getPixelAlpha call. Cache one
    // byte per texel for each encountered city frame, shared by all copies.
    const frame = image.frame;
    if ((image.texture.key === "props:city" || image.texture.key === "anims:city" ||
         image.texture.key === "props:roadside") && !frame.trimmed && !frame.rotated) {
      let mask = this.masks.get(frame);
      if (!mask) {
        const ctx = this.context ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true }) ?? undefined;
        if (ctx) {
          const { cutWidth: w, cutHeight: h } = frame;
          ctx.canvas.width = w;
          ctx.canvas.height = h;
          ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, w, h, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h).data;
          mask = new Uint8Array(w * h);
          for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3];
          this.masks.set(frame, mask);
        }
      }
      if (mask) return mask[Math.floor(v) * frame.cutWidth + column] >= SOLID;
    }
    const alpha = this.scene.textures.getPixelAlpha(column, Math.floor(v), image.texture.key, image.frame.name);
    return (alpha ?? 0) >= SOLID;
  }
}
