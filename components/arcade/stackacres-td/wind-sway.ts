import type Phaser from "phaser4";
import type { Point } from "@/lib/stackacres-td/movement";
import { RUSTLE_COOLDOWN_MS, RUSTLE_REACH, rustleOffset, swayOffset } from "@/lib/stackacres-td/wind";

interface Part {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  lever: number;
  amp: number;
  rustle: boolean;
  rustleAt: number | null;
  lastRustle: number;
  offset: number;
}

const VIEW_MARGIN = 96;

/** Lays one image exactly over another of the same frame. A swaying one is held by its foot and not its corner, so its
 *  position alone does not say where it is drawn. */
export function standWhere(image: Phaser.GameObjects.Image, over: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
  return image.setOrigin(over.originX, over.originY).setScale(over.scaleX, over.scaleY).setPosition(over.x, over.y);
}

export class WindSway {
  private parts: Part[] = [];

  clear(): void {
    this.parts = [];
  }

  add(image: Phaser.GameObjects.Image, x: number, y: number, amp: number, rustle: boolean): void {
    const left = image.x - image.displayOriginX * image.scaleX;
    const top = image.y - image.displayOriginY * image.scaleY;
    image.setOrigin((x - left) / image.displayWidth, (y - top) / image.displayHeight).setPosition(x, y);
    const lever = Math.max(1, y - top);
    this.parts.push({ image, x, y, lever, amp, rustle, rustleAt: null, lastRustle: Number.NEGATIVE_INFINITY, offset: 0 });
  }

  update(timeMs: number, feet: Point, walking: boolean, reducedMotion: boolean, view: Phaser.Geom.Rectangle): void {
    const left = view.x - VIEW_MARGIN;
    const right = view.right + VIEW_MARGIN;
    const top = view.y - VIEW_MARGIN;
    const bottom = view.bottom + VIEW_MARGIN * 2;
    for (const part of this.parts) {
      if (part.x < left || part.x > right || part.y < top || part.y > bottom) continue;
      let offset = 0;
      if (!reducedMotion) {
        offset = swayOffset(timeMs, part.x, part.y, part.amp);
        if (part.rustle) {
          const brushed =
            walking &&
            Math.abs(feet.x - part.x) <= RUSTLE_REACH.x &&
            Math.abs(feet.y - part.y) <= RUSTLE_REACH.y &&
            timeMs - part.lastRustle > RUSTLE_COOLDOWN_MS;
          if (part.rustleAt === null && brushed) part.rustleAt = timeMs;
          if (part.rustleAt !== null) {
            const rustle = rustleOffset(timeMs - part.rustleAt);
            if (rustle === null) {
              part.rustleAt = null;
              part.lastRustle = timeMs;
            } else {
              offset = rustle;
            }
          }
        }
      }
      if (offset !== part.offset) {
        part.offset = offset;
        part.image.rotation = Math.atan2(offset, part.lever);
      }
    }
  }
}
