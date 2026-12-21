import Phaser from "phaser";
import type { Point } from "@/lib/stackacres-td/movement";
import { BUS_ARRIVES_HOUR, BUS_LEAVES_HOUR } from "@/lib/stackacres/supply-bus";
import { TRUCK_ROUTES, truckFootprint, truckPoseAt, type TruckFacing, type TruckPose } from "@/lib/stackacres-td/supply-truck";

/**
 * The Supply Truck (lib/stackacres/supply-bus.ts) on the Homestead and in Town. It drives in from off the map along
 * a road, parks to be loaded, and drives back out the way it came (lib/stackacres-td/supply-truck.ts). It is only a
 * picture of the clock: the sheet it opens and the Gold are the server's.
 */

const TEXTURE = "delivery-truck";
/** Each facing's first frame in the sheet (six frames each) and where its path point sits in a 144px frame. */
const FACING: Record<TruckFacing, { frame: number; ox: number; oy: number }> = {
  right: { frame: 0, ox: 76.5 / 144, oy: 131 / 144 },
  up: { frame: 6, ox: 80 / 144, oy: 67.5 / 144 },
  left: { frame: 12, ox: 67.5 / 144, oy: 131 / 144 },
  down: { frame: 18, ox: 80 / 144, oy: 82 / 144 },
};
const WHEEL_FRAME_MS = 90;

export class SupplyBusRig {
  private image: Phaser.GameObjects.Sprite | null = null;
  private shadow: Phaser.GameObjects.Ellipse | null = null;
  private pose: TruckPose | null = null;
  private area: "homestead" | "city" = "city";

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
  ) {}

  /** Where the farmer stands to load it. */
  get front(): Point {
    return TRUCK_ROUTES[this.area].stand;
  }

  /** What he faces while loading: the truck itself. */
  get face(): Point {
    return this.pose?.at ?? TRUCK_ROUTES[this.area].stand;
  }

  /** Draws the truck for this hour, or takes it away. Returns true when it parked or pulled out, so the walk grid can be rebuilt. */
  update(area: "homestead" | "city" | "other", isHere: boolean, hour: number, time: number): boolean {
    if (this.image && !this.image.scene) {
      this.image = null;
      this.shadow = null;
    }
    const wasParked = this.pose?.parked ?? false;
    this.pose = area !== "other" && isHere ? truckPoseAt(TRUCK_ROUTES[area], hour, BUS_ARRIVES_HOUR, BUS_LEAVES_HOUR) : null;
    if (area !== "other") this.area = area;
    if (!this.pose) {
      this.image?.setVisible(false);
      this.shadow?.setVisible(false);
      return wasParked;
    }
    if (!this.image) {
      this.image = this.keep(this.scene.add.sprite(0, 0, TEXTURE, 0));
      this.shadow = this.keep(this.scene.add.ellipse(0, 0, 10, 10, 0x140c1c, 0.28).setDepth(-1));
    }
    const { at, facing, parked } = this.pose;
    const look = FACING[facing];
    const step = parked ? 0 : Math.floor(time / WHEEL_FRAME_MS) % 6;
    const foot = truckFootprint(facing);
    if (this.image.depth !== at.y + foot.down) this.image.setDepth(at.y + foot.down);
    this.image
      .setFrame(look.frame + step)
      .setOrigin(look.ox, look.oy)
      .setPosition(Math.round(at.x), Math.round(at.y))
      .setVisible(true);
    this.shadow
      ?.setPosition(Math.round(at.x), Math.round(at.y + foot.down - 4))
      .setSize(foot.halfW * 2, 8)
      .setDisplaySize(foot.halfW * 2, 8)
      .setVisible(true);
    return parked !== wasParked;
  }

  /** Whether a map point is on the truck. Only while it is parked: nobody loads a moving truck. */
  hit(point: Point): boolean {
    if (!this.pose?.parked || !this.image?.visible) return false;
    return this.image.getBounds().contains(point.x, point.y);
  }

  /** The squares it stands on while parked, as tile columns and rows, for the walk grid. A moving truck blocks nothing. */
  tiles(tile: number): { tx: number; ty: number }[] {
    if (!this.pose?.parked) return [];
    const { at, facing } = this.pose;
    const foot = truckFootprint(facing);
    const out: { tx: number; ty: number }[] = [];
    for (let tx = Math.floor((at.x - foot.halfW) / tile); tx <= Math.floor((at.x + foot.halfW - 1) / tile); tx += 1) {
      for (let ty = Math.floor((at.y - foot.up) / tile); ty <= Math.floor((at.y + foot.down - 1) / tile); ty += 1) out.push({ tx, ty });
    }
    return out;
  }
}
