import Phaser from "phaser4";
import { SHADOW_SMOOTHNESS, sortAt } from "./depth";
import { CHARACTER_CELL, CHARACTER_ORIGIN_Y } from "@/lib/stackacres-td/character-frame";
import type { Dir } from "@/lib/stackacres-td/npc-routine";
import type { Tile, WalkerView } from "@/lib/stackacres-td/work-board";
import type { Mood } from "@/lib/stackacres-td/work-store";
import type { Worksite, WorksiteEvent } from "@/lib/stackacres-td/worksite";

const WALK_TIMED_FOR = 40;
const STRIDE_TIMED_FOR = 72;
const MOVING = new Set(["walk", "carry", "basket"]);
const SIM_STEP_MS = 50;
const MAX_CATCH_UP_MS = 250;

interface CrewNode {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  tween: Phaser.Tweens.Tween | null;
  at: Tile;
  anim: string;
  cart: Phaser.GameObjects.Sprite | null;
  cartKey: string;
  raise: number;
}

const CART_TEXTURE = "shopping-cart";
const CART_FRAMES = 3;
const CART_FACINGS: readonly Dir[] = ["down", "up", "left", "right"];
const CART_AHEAD: Record<Dir, { x: number; y: number }> = {
  down: { x: 0, y: 12 }, up: { x: 0, y: -9 }, left: { x: -19, y: 3 }, right: { x: 19, y: 3 },
};
const CART_STILL_FRAME = 0;
const CART_ORIGIN_Y = 30 / 32;
function fullness(items: number): number {
  return items <= 0 ? 0 : items < 3 ? 1 : items < 5 ? 2 : 3;
}

interface CrewSite {
  step(ms: number): WorksiteEvent[];
  view(): { workers: readonly WalkerView[]; customers: readonly WalkerView[] };
}

const GLANCE_EVERY: Partial<Record<Mood, number>> = { impatient: 2600, cross: 1200 };
const GLANCE_FOR_MS = 500;
const GLANCES: readonly Dir[] = ["down", "left", "right"];
export class WorksiteCrew<Site extends CrewSite = Worksite> {
  private readonly nodes = new Map<string, CrewNode>();
  private clock = 0;
  private owed = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly site: Site,
    private readonly tile: number,
    private readonly standing: Record<Dir, string>,
    private readonly onEvents: (events: WorksiteEvent[]) => void = () => {},
  ) {
    if (!scene.textures.exists(CART_TEXTURE)) return;
    CART_FACINGS.forEach((facing, d) => {
      for (let full = 0; full < 4; full++) {
        const key = `cart_${full}_${facing}`;
        if (scene.anims.exists(key)) continue;
        const start = (full * CART_FACINGS.length + d) * CART_FRAMES;
        scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(CART_TEXTURE, { start, end: start + CART_FRAMES - 1 }), frameRate: 6, repeat: -1 });
      }
    });
  }

  update(delta: number, reducedMotion: boolean): readonly WalkerView[] {
    this.clock += delta;
    this.owed = Math.min(this.owed + delta, MAX_CATCH_UP_MS);
    const happened: WorksiteEvent[] = [];
    for (; this.owed >= SIM_STEP_MS; this.owed -= SIM_STEP_MS) happened.push(...this.site.step(SIM_STEP_MS));
    if (happened.length > 0) this.onEvents(happened);
    const view = this.site.view();
    const seen = new Set<string>();
    for (const walker of [...view.workers, ...view.customers]) {
      seen.add(walker.id);
      this.draw(walker, reducedMotion);
    }
    for (const [id, node] of this.nodes) {
      if (seen.has(id)) continue;
      this.remove(node);
      this.nodes.delete(id);
    }
    return view.workers;
  }

  view(): ReturnType<Site["view"]> {
    return this.site.view() as ReturnType<Site["view"]>;
  }

  workerAt(at: { x: number; y: number }): { name: string; x: number; y: number } | null {
    for (const worker of this.site.view().workers) {
      const node = this.nodes.get(worker.id);
      if (!node) continue;
      const { sprite } = node;
      const x = sprite.x - (sprite.originX - 0.5) * CHARACTER_CELL;
      const y = sprite.y - (sprite.originY - CHARACTER_ORIGIN_Y) * CHARACTER_CELL;
      if (at.x >= x - 9 && at.x <= x + 9 && at.y >= y - 30 && at.y <= y + 3) return { name: worker.id, x, y };
    }
    return null;
  }

  /** Where everyone is standing, for the farmer to walk round. */
  people(): { x: number; y: number }[] {
    return [...this.nodes.values()].map(({ sprite }) => ({ x: sprite.x, y: sprite.y }));
  }

  destroy(): void {
    for (const node of this.nodes.values()) this.remove(node);
    this.nodes.clear();
  }

  private centre(tile: Tile): { x: number; y: number } {
    return { x: tile.tx * this.tile + this.tile / 2, y: tile.ty * this.tile + this.tile / 2 };
  }

  private node(walker: WalkerView): CrewNode {
    let node = this.nodes.get(walker.id);
    if (node) return node;
    const { x, y } = this.centre(walker.from);
    const sprite = this.scene.add.sprite(x, y, walker.sprite, this.standing[walker.facing]).setOrigin(0.5, CHARACTER_ORIGIN_Y).setDepth(y);
    this.scene.anims.createFromAseprite(walker.sprite, undefined, sprite);
    const shadow = this.scene.add.ellipse(x + 1, y + 1, 13, 4, 0x140c1c, 0.28).setDepth(-1).setSmoothness(SHADOW_SMOOTHNESS);
    const shopping = (walker as { mood?: Mood }).mood !== undefined;
    const cart = shopping && this.scene.textures.exists(CART_TEXTURE)
      ? this.scene.add.sprite(x, y, CART_TEXTURE, 0).setOrigin(0.5, CART_ORIGIN_Y)
      : null;
    node = { sprite, shadow, tween: null, at: walker.from, anim: "", cart, cartKey: "", raise: 0 };
    this.nodes.set(walker.id, node);
    return node;
  }

  private draw(walker: WalkerView, reducedMotion: boolean): void {
    const node = this.node(walker);

    if (walker.tile.tx !== node.at.tx || walker.tile.ty !== node.at.ty) {
      node.at = walker.tile;
      node.tween?.stop();
      node.tween = null;
      const to = this.centre(walker.tile);
      if (reducedMotion || walker.stepLeft <= 0) {
        this.place(node, to.x, to.y);
      } else {
        node.tween = this.scene.tweens.add({
          targets: node.sprite,
          x: to.x,
          y: to.y,
          duration: walker.stepLeft,
          ease: "Linear",
          onUpdate: () => this.place(node, node.sprite.x, node.sprite.y),
          onComplete: () => {
            node.tween = null;
          },
        });
      }
    }

    if (node.raise !== (walker.raise ?? 0)) {
      node.raise = walker.raise ?? 0;
      this.place(node, node.sprite.x, node.sprite.y);
    }
    // The simulated feet stay on the walkable square below the seat.
    // Scan frames have straight legs, so their upper body starts 5px higher.
    const seated = walker.atTill && (reducedMotion || walker.doing === "idle");
    const lift = walker.atTill ? (seated ? 10 : 5) : 0;
    const originY = CHARACTER_ORIGIN_Y + lift / CHARACTER_CELL;
    if (node.sprite.originY !== originY) {
      node.sprite.setOrigin(0.5 + (walker.atTill ? 3 / CHARACTER_CELL : 0), originY);
      node.shadow.setVisible(!walker.atTill);
      if (node.sprite.isCropped) node.sprite.setCrop();
    }
    this.pushCart(node, walker, reducedMotion);
    if (node.cart?.visible && this.holdStill(node, walker, reducedMotion)) return;
    if (reducedMotion) {
      if (node.sprite.anims.isPlaying) node.sprite.anims.stop();
      const sit = seated ? node.sprite.anims.get(`sit_${walker.facing}`)?.frames[0]?.textureFrame : undefined;
      const frame = sit ?? this.standing[walker.facing];
      if (node.sprite.frame.name !== String(frame)) node.sprite.setFrame(frame);
      if (seated && !node.sprite.isCropped) this.seatAtCounter(node);
      node.anim = "";
      return;
    }
    const key = this.animKey(node, walker);
    const tag = key.slice(0, key.lastIndexOf("_"));
    const stride = (node.sprite.anims.animationManager.get(key) ?? node.sprite.anims.get(key))?.frames.length === 8;
    const timeScale =
      MOVING.has(tag) && walker.stepMs > 0 ? (this.tile * 1000) / walker.stepMs / (stride ? STRIDE_TIMED_FOR : WALK_TIMED_FOR) : 1;
    if (key !== node.anim || !node.sprite.anims.isPlaying) {
      node.sprite.play({ key, repeat: -1, timeScale });
      if (seated) this.seatAtCounter(node);
      node.anim = key;
    } else {
      node.sprite.anims.timeScale = timeScale;
    }
  }

  private seatAtCounter(node: CrewNode): void {
    // The seated pose extends two pixels beyond the narrow end of the
    // counter. Hide the lap below its top edge, two pixels above the feet.
    node.sprite.setCrop(0, 0, CHARACTER_CELL, CHARACTER_ORIGIN_Y * CHARACTER_CELL - 2);
  }

  private holdStill(node: CrewNode, walker: WalkerView & { mood?: Mood }, reducedMotion: boolean): boolean {
    const still = walker.doing === "idle" || (reducedMotion && MOVING.has(walker.doing));
    if (!still) return false;
    const frame = node.sprite.anims.get(`basket_${walker.facing}`)?.frames[CART_STILL_FRAME]?.textureFrame;
    if (frame === undefined) return false;
    if (node.sprite.anims.isPlaying) node.sprite.anims.stop();
    if (node.sprite.frame.name !== String(frame)) node.sprite.setFrame(frame);
    node.anim = "";
    return true;
  }

  private animKey(node: CrewNode, walker: WalkerView & { mood?: Mood }): string {
    if (walker.atTill && walker.doing === "idle") return `sit_${walker.facing}`;
    const facing = this.facingNow(walker);
    const doing = walker.doing === "walk" && node.cart?.visible ? "basket" : walker.doing;
    const has = (tag: string) => node.sprite.anims.get(`${tag}_${facing}`) !== undefined || this.scene.anims.exists(`${tag}_${facing}`);
    if (has(doing)) return `${doing}_${facing}`;
    return `${MOVING.has(doing) ? "walk" : "idle"}_${facing}`;
  }

  private facingNow(walker: WalkerView & { mood?: Mood }): Dir {
    const every = walker.mood ? GLANCE_EVERY[walker.mood] : undefined;
    if (!every || walker.doing !== "idle") return walker.facing;
    let seed = 0;
    for (const c of walker.id) seed = (seed * 31 + c.charCodeAt(0)) % 997;
    const t = (this.clock + seed * 7) % every;
    if (t >= GLANCE_FOR_MS) return walker.facing;
    return GLANCES[Math.floor((this.clock + seed) / every) % GLANCES.length];
  }

  private place(node: CrewNode, x: number, y: number): void {
    sortAt(node.sprite.setPosition(x, y), Math.round(y) + node.raise);
    node.shadow.setPosition(Math.round(x) + 1, Math.round(y) + 1);
    this.holdCart(node);
  }

  private holdCart(node: CrewNode): void {
    if (!node.cart) return;
    const facing = CART_FACINGS.find((f) => node.cartKey.endsWith(`_${f}`)) ?? "down";
    const ahead = CART_AHEAD[facing];
    node.cart.setPosition(node.sprite.x + ahead.x, node.sprite.y + ahead.y);
    sortAt(node.cart, Math.round(node.sprite.y) + (facing === "up" ? -1 : 1));
  }

  private pushCart(node: CrewNode, walker: WalkerView, reducedMotion: boolean): void {
    if (!node.cart) return;
    const has = (walker as { cart?: boolean }).cart ?? true;
    node.cart.setVisible(has);
    if (!has) return;
    const facing = walker.facing;
    const key = `cart_${fullness(walker.carrying)}_${facing}`;
    const moving = !reducedMotion && MOVING.has(walker.doing) && walker.stepLeft > 0;
    if (key !== node.cartKey) {
      node.cartKey = key;
      node.cart.play({ key, repeat: -1 });
    }
    if (moving) {
      node.cart.anims.timeScale = (this.tile * 1000) / walker.stepMs / WALK_TIMED_FOR;
      if (!node.cart.anims.isPlaying) node.cart.anims.resume();
    } else if (node.cart.anims.isPlaying) {
      node.cart.anims.pause();
    }
    this.holdCart(node);
  }

  private remove(node: CrewNode): void {
    node.tween?.stop();
    node.cart?.destroy();
    node.sprite.destroy();
    node.shadow.destroy();
  }
}
