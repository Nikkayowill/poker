import Phaser from "phaser";
import type { Point } from "@/lib/stackacres-td/movement";
import { BUS_ARRIVES_HOUR, BUS_LEAVES_HOUR } from "@/lib/stackacres/supply-bus";

/**
 * The supply bus (lib/stackacres/supply-bus.ts) at the City's market square: it pulls in from the west when the
 * morning comes, stands with its door open while there is loading to do, and drives off east in the evening. It is
 * only a picture of the clock: the sheet it opens and the Gold are the server's.
 */

/** Where the bus stands: its wheels on this line, centred here. */
const STOP: Point = { x: 592, y: 472 };
/** Texture size, and how far down the picture the wheels sit (the opening's bus, art/stackacres-td). */
const WIDTH = 96;
const HEIGHT = 64;
const WHEELS_Y = 52 / 64;
/** How far off the stop it starts and ends, and how long it takes to come in and go (game hours). */
const OFFSCREEN = 280;
const DRIVE_HOURS = 0.5;

/** Where the farmer stands to load it: just in front, and what he faces. */
export const BUS_FRONT: Point = { x: STOP.x, y: STOP.y + 18 };
export const BUS_FACE: Point = { x: STOP.x, y: STOP.y - 16 };

export class SupplyBusRig {
  private image: Phaser.GameObjects.Image | null = null;
  private shadow: Phaser.GameObjects.Ellipse | null = null;
  private here = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
  ) {}

  /** Whether the bus is standing in the City now (so its tiles are blocked and a tap can land on it). */
  get standing(): boolean {
    return this.here;
  }

  /** Draws the bus for this hour, or takes it away. Returns true if it came or went, so the walk grid can be rebuilt. */
  update(inCity: boolean, isHere: boolean, hour: number): boolean {
    if (this.image && !this.image.scene) {
      this.image = null;
      this.shadow = null;
    }
    const showing = inCity && isHere;
    if (!showing) {
      const changed = this.here;
      this.image?.setVisible(false);
      this.shadow?.setVisible(false);
      this.here = false;
      return changed;
    }
    if (!this.image) {
      this.image = this.keep(this.scene.add.image(STOP.x, STOP.y, "bus").setOrigin(0.5, WHEELS_Y));
      this.shadow = this.keep(this.scene.add.ellipse(STOP.x, STOP.y + 2, 86, 9, 0x140c1c, 0.3).setDepth(-1));
    }
    const arrived = Phaser.Math.Clamp((hour - BUS_ARRIVES_HOUR) / DRIVE_HOURS, 0, 1);
    const leaving = Phaser.Math.Clamp((hour - (BUS_LEAVES_HOUR - DRIVE_HOURS)) / DRIVE_HOURS, 0, 1);
    const x = STOP.x - (1 - arrived) * OFFSCREEN + leaving * OFFSCREEN;
    const parked = arrived >= 1 && leaving <= 0;
    this.image.setTexture(parked ? "bus-open" : "bus").setVisible(true).setPosition(x, STOP.y).setDepth(STOP.y + 0.5);
    this.shadow?.setVisible(true).setPosition(x, STOP.y + 2);
    const changed = !this.here;
    this.here = true;
    return changed;
  }

  /** Whether a map point is on the bus. Only while it is parked: nobody loads a moving bus. */
  hit(point: Point): boolean {
    if (!this.here || !this.image) return false;
    if (Math.abs(this.image.x - STOP.x) > 4) return false;
    return point.x >= STOP.x - WIDTH / 2 && point.x <= STOP.x + WIDTH / 2 && point.y >= STOP.y - HEIGHT * WHEELS_Y && point.y <= STOP.y + 12;
  }

  /** The squares it stands on, as tile columns and rows, for the farmer's walk grid: its feet, not its roof. */
  tiles(tile: number): { tx: number; ty: number }[] {
    if (!this.here) return [];
    const out: { tx: number; ty: number }[] = [];
    for (let tx = Math.floor((STOP.x - WIDTH / 2 + 4) / tile); tx <= Math.floor((STOP.x + WIDTH / 2 - 4) / tile); tx += 1) {
      for (let ty = Math.floor((STOP.y - 24) / tile); ty <= Math.floor(STOP.y / tile); ty += 1) out.push({ tx, ty });
    }
    return out;
  }
}
