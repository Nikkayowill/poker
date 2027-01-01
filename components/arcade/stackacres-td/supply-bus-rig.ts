import Phaser from "phaser4";
import type { Point } from "@/lib/stackacres-td/movement";
import { SEE_THROUGH_ALPHA, fadeStep } from "@/lib/stackacres-td/see-through";
import { BUS_ARRIVES_HOUR, BUS_LEAVES_HOUR } from "@/lib/stackacres/supply-bus";
import type { Body } from "@/lib/stackacres-td/elbow-room";
import { TRUCK_ROUTES, truckFootprint, truckHeldUp, truckLate, truckPoseAt, type TruckFacing, type TruckPose } from "@/lib/stackacres-td/supply-truck";

const TEXTURE = "delivery-truck";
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
  private late = 0;
  private lastHour = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
  ) {}

  get front(): Point {
    return TRUCK_ROUTES[this.area].stand;
  }

  get face(): Point {
    return this.pose?.at ?? TRUCK_ROUTES[this.area].stand;
  }

  update(area: "homestead" | "city" | "other", isHere: boolean, hour: number, time: number, onFoot: readonly Point[]): boolean {
    if (this.image && !this.image.scene) {
      this.image = null;
      this.shadow = null;
    }
    const wasParked = this.pose?.parked ?? false;
    this.late = area === this.area && this.pose ? truckLate(this.late, hour - this.lastHour, truckHeldUp(this.pose, onFoot)) : 0;
    this.lastHour = hour;
    const due = hour - this.late;
    // Held up on its way out, it finishes the drive after its time.
    this.pose = area !== "other" && (isHere || this.late > 0) ? truckPoseAt(TRUCK_ROUTES[area], due, BUS_ARRIVES_HOUR, BUS_LEAVES_HOUR) : null;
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

  /** The truck as something to walk round while it drives. Parked, the ground under it is closed instead. */
  bodies(): Body[] {
    if (!this.pose || this.pose.parked) return [];
    const { halfW, up, down } = truckFootprint(this.pose.facing);
    return [{ ...this.pose.at, rx: halfW + 8, ry: Math.max(up, down) + 6 }];
  }

  /** Fades the truck while the farmer or an animal stands behind it, the way a building does. */
  veil(standing: readonly Point[], deltaMs: number, reducedMotion: boolean): void {
    if (!this.image?.visible || !this.pose) return;
    const box = this.image.getBounds();
    const baseY = this.pose.at.y;
    const body = truckFootprint(this.pose.facing);
    const hides = standing.some((feet) => feet.y < baseY && feet.y > box.top + 12 && Math.abs(feet.x - this.pose!.at.x) < body.halfW);
    const target = hides ? SEE_THROUGH_ALPHA : 1;
    if (this.image.alpha !== target) this.image.setAlpha(reducedMotion ? target : fadeStep(this.image.alpha, target, deltaMs));
  }

  hit(point: Point): boolean {
    if (!this.pose?.parked || !this.image?.visible) return false;
    return this.image.getBounds().contains(point.x, point.y);
  }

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
