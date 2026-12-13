import Phaser from "phaser";
import type { Point } from "@/lib/stackacres-td/movement";
import { BUS_ARRIVES_HOUR, BUS_LEAVES_HOUR } from "@/lib/stackacres/supply-bus";

/**
 * The supply bus (lib/stackacres/supply-bus.ts) makes the trip in two pictures:
 * it arrives at the Homestead's east-side back road to be loaded, then enters
 * Town Square from the City's east road and drives west through town. It is
 * only a picture of the clock: the sheet it opens and the Gold are the server's.
 */

/** Where the truck waits on the Homestead's east-side loading road. */
const HOMESTEAD_STOP: Point = { x: 832, y: 464 };
/** Where it pauses in Town Square after coming in from the east. */
const CITY_STOP: Point = { x: 592, y: 472 };
/** Texture size, and how far down the picture the wheels sit (the opening's bus, art/stackacres-td). */
const WIDTH = 96;
const HEIGHT = 64;
const WHEELS_Y = 52 / 64;
/** How far off the stop it starts and ends, and how long it takes to come in and go (game hours). */
const OFFSCREEN = 280;
const DRIVE_HOURS = 0.5;

export class SupplyBusRig {
  private image: Phaser.GameObjects.Image | null = null;
  private shadow: Phaser.GameObjects.Ellipse | null = null;
  private here = false;
  private parked = false;
  private stop = CITY_STOP;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
  ) {}

  /** Whether the bus is standing in the current area's road (so its tiles are blocked and a tap can land on it). */
  get standing(): boolean {
    return this.here;
  }

  get front(): Point {
    return { x: this.stop.x, y: this.stop.y + 18 };
  }

  get face(): Point {
    return { x: this.stop.x, y: this.stop.y - 16 };
  }

  /** Draws the bus for this hour, or takes it away. Returns true if it came or went, so the walk grid can be rebuilt. */
  update(area: "homestead" | "city" | "other", isHere: boolean, hour: number): boolean {
    if (this.image && !this.image.scene) {
      this.image = null;
      this.shadow = null;
    }
    const showing = (area === "homestead" || area === "city") && isHere;
    if (!showing) {
      const changed = this.here;
      this.image?.setVisible(false);
      this.shadow?.setVisible(false);
      this.here = false;
      this.parked = false;
      return changed;
    }
    const stop = area === "homestead" ? HOMESTEAD_STOP : CITY_STOP;
    this.stop = stop;
    if (!this.image) {
      this.image = this.keep(this.scene.add.image(stop.x, stop.y, "bus").setOrigin(0.5, WHEELS_Y));
      this.shadow = this.keep(this.scene.add.ellipse(stop.x, stop.y + 2, 86, 9, 0x140c1c, 0.3).setDepth(-1));
    }
    const arrived = Phaser.Math.Clamp((hour - BUS_ARRIVES_HOUR) / DRIVE_HOURS, 0, 1);
    const leaving = Phaser.Math.Clamp((hour - (BUS_LEAVES_HOUR - DRIVE_HOURS)) / DRIVE_HOURS, 0, 1);
    // The Homestead loading yard is approached from the east/back road. Town
    // is reached from the City's east edge and crossed westward, matching the
    // Homestead gate on that edge instead of making the truck appear from the
    // wrong side of the map.
    const direction = area === "homestead" ? 1 : -1;
    const x = stop.x + direction * (1 - arrived) * OFFSCREEN + direction * leaving * OFFSCREEN;
    const parked = arrived >= 1 && leaving <= 0;
    this.parked = parked;
    this.image.setTexture(parked ? "bus-open" : "bus").setVisible(true).setPosition(x, stop.y).setDepth(stop.y + 0.5);
    this.shadow?.setVisible(true).setPosition(x, stop.y + 2);
    const changed = !this.here;
    this.here = true;
    return changed;
  }

  /** Whether a map point is on the bus. Only while it is parked: nobody loads a moving bus. */
  hit(point: Point): boolean {
    if (!this.here || !this.parked || !this.image) return false;
    return point.x >= this.image.x - WIDTH / 2 && point.x <= this.image.x + WIDTH / 2 && point.y >= this.image.y - HEIGHT * WHEELS_Y && point.y <= this.image.y + 12;
  }

  /** The squares it stands on, as tile columns and rows, for the farmer's walk grid: its feet, not its roof. */
  tiles(tile: number): { tx: number; ty: number }[] {
    if (!this.here) return [];
    const out: { tx: number; ty: number }[] = [];
    const x = this.image?.x ?? this.stop.x;
    const y = this.image?.y ?? this.stop.y;
    for (let tx = Math.floor((x - WIDTH / 2 + 4) / tile); tx <= Math.floor((x + WIDTH / 2 - 4) / tile); tx += 1) {
      for (let ty = Math.floor((y - 24) / tile); ty <= Math.floor(y / tile); ty += 1) out.push({ tx, ty });
    }
    return out;
  }
}
