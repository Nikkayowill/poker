import Phaser from "phaser";
import { SHADOW_SMOOTHNESS, sortAt } from "./depth";
import { CHARACTER_ORIGIN_Y } from "@/lib/stackacres-td/character-frame";
import type { Dir } from "@/lib/stackacres-td/npc-routine";
import type { Tile, WalkerView } from "@/lib/stackacres-td/work-board";
import type { Mood } from "@/lib/stackacres-td/work-store";
import type { Worksite, WorksiteEvent } from "@/lib/stackacres-td/worksite";

/** The pace each walk was timed for, px a second: the NPC sheets' four-frame walk (npc-walkers.ts), and the
 *  eight-frame stride the grocery's people have (art/stackacres-td/lpc/build.py STRIDE_MS, the farmer's pace).
 *  Played at the walker's own speed over this, the feet keep up with the ground instead of sliding over it. */
const WALK_TIMED_FOR = 40;
const STRIDE_TIMED_FOR = 72;
/** Moving tags: their speed follows the walker's. */
const MOVING = new Set(["walk", "carry", "basket"]);
/** Longest frame the site is stepped by, so a tab coming back from the background doesn't fast-forward it. */
/** The sim moves in fixed steps, so a day plays out the same at any frame rate; a slow frame catches up at most this far. */
const SIM_STEP_MS = 50;
const MAX_CATCH_UP_MS = 250;

interface CrewNode {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  tween: Phaser.Tweens.Tween | null;
  /** The grid square the sprite was last sent to. */
  at: Tile;
  anim: string;
  /** The shopping cart a customer pushes ahead of them. */
  cart: Phaser.GameObjects.Sprite | null;
  cartKey: string;
  /** Drawn this far in front of where they stand: over the chair they sit on. */
  raise: number;
}

/** The cart's sheet (art/stackacres-td/limezu/carts.py): three frames a row, a row per fullness and facing. */
export const CART_TEXTURE = "shopping-cart";
const CART_FRAMES = 3;
const CART_FACINGS: readonly Dir[] = ["down", "up", "left", "right"];
/** Where the cart sits from the pusher's feet, so the ends of its handle meet the hands of the pack's push cart pose. */
const CART_AHEAD: Record<Dir, { x: number; y: number }> = { down: { x: 0, y: 14 }, up: { x: 0, y: 0 }, left: { x: -15, y: 3 }, right: { x: 15, y: 3 } };
/** The frame of the push they stand on when the cart is still: feet under them, hands on the handle. */
const CART_STILL_FRAME = 2;
/** The cart's feet, as a share of its 32 px frame. */
const CART_ORIGIN_Y = 30 / 32;
/** How full the basket looks: the pack draws empty and three loads. */
function fullness(items: number): number {
  return items <= 0 ? 0 : items < 3 ? 1 : items < 5 ? 2 : 3;
}

/**
 * Draws a worksite (lib/stackacres-td/worksite.ts): its hired hands and customers on their character
 * sheets. The site decides everything. Each time someone sets off for a new grid square the sprite is
 * tweened across to it over the time the step takes, so the picture never runs ahead of or lags behind
 * the square the site has them on. With reduced motion they are placed on their square and stand still.
 *
 * How a customer feels shows in how they stand, never in a bubble over them: someone getting impatient
 * in a queue glances about, back over their shoulder and to the side, and more often the crosser they get.
 */

/** Anything that decides where its people are and what they are doing: the Market's worksite, the restaurant's floor. */
export interface CrewSite {
  step(ms: number): WorksiteEvent[];
  view(): { workers: readonly WalkerView[]; customers: readonly WalkerView[] };
}

/** How often a waiting customer glances about, by mood, in ms; calm customers don't. */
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
    /** Told what happened in the shop each frame (a sale, a delivery), for its sounds. */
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

  update(delta: number, reducedMotion: boolean): void {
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
  }

  /** The shop as it stands now: who is on, who is in, whether it is open. */
  view(): ReturnType<Site["view"]> {
    return this.site.view() as ReturnType<Site["view"]>;
  }

  /** The member of staff drawn under a map point, if any: their name and where they stand. */
  workerAt(at: { x: number; y: number }): { name: string; x: number; y: number } | null {
    for (const worker of this.site.view().workers) {
      const node = this.nodes.get(worker.id);
      if (!node) continue;
      const { x, y } = node.sprite;
      // The body, from the feet up, a little wider than the sprite's own figure so a finger finds it.
      if (at.x >= x - 9 && at.x <= x + 9 && at.y >= y - 30 && at.y <= y + 3) return { name: worker.id, x, y };
    }
    return null;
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
    this.pushCart(node, walker, reducedMotion);
    if (node.cart?.visible && this.holdStill(node, walker, reducedMotion)) return;
    if (reducedMotion) {
      if (node.sprite.anims.isPlaying) node.sprite.anims.stop();
      if (node.sprite.frame.name !== this.standing[walker.facing]) node.sprite.setFrame(this.standing[walker.facing]);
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
      node.anim = key;
    } else {
      node.sprite.anims.timeScale = timeScale;
    }
  }

  /** Someone standing with a cart keeps their hands on it, unless they are glancing about. False when they are doing anything else. */
  private holdStill(node: CrewNode, walker: WalkerView & { mood?: Mood }, reducedMotion: boolean): boolean {
    const still = walker.doing === "idle" || (reducedMotion && MOVING.has(walker.doing));
    if (!still || (!reducedMotion && this.facingNow(walker) !== walker.facing)) return false;
    const frame = node.sprite.anims.get(`basket_${walker.facing}`)?.frames[CART_STILL_FRAME]?.textureFrame;
    if (frame === undefined) return false;
    if (node.sprite.anims.isPlaying) node.sprite.anims.stop();
    if (node.sprite.frame.name !== String(frame)) node.sprite.setFrame(frame);
    node.anim = "";
    return true;
  }

  /**
   * The animation for what they're doing, facing the way they face: a customer with a cart pushes it; a sheet without the action's tag (an older character) falls back to walking or
   * standing, so nothing is ever left without a pose.
   */
  private animKey(node: CrewNode, walker: WalkerView & { mood?: Mood }): string {
    const facing = this.facingNow(walker);
    const doing = walker.doing === "walk" && node.cart?.visible ? "basket" : walker.doing;
    const has = (tag: string) => node.sprite.anims.get(`${tag}_${facing}`) !== undefined || this.scene.anims.exists(`${tag}_${facing}`);
    if (has(doing)) return `${doing}_${facing}`;
    return `${MOVING.has(doing) ? "walk" : "idle"}_${facing}`;
  }

  /** Which way they face this frame: their own, or a glance about while they wait out of patience. */
  private facingNow(walker: WalkerView & { mood?: Mood }): Dir {
    const every = walker.mood ? GLANCE_EVERY[walker.mood] : undefined;
    if (!every || walker.doing !== "idle") return walker.facing;
    // Each person on their own beat, so a queue doesn't turn as one.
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

  /** The cart keeps its place ahead of its customer, behind them when they face away from the camera. */
  private holdCart(node: CrewNode): void {
    if (!node.cart) return;
    const facing = CART_FACINGS.find((f) => node.cartKey.endsWith(`_${f}`)) ?? "down";
    const ahead = CART_AHEAD[facing];
    node.cart.setPosition(node.sprite.x + ahead.x, node.sprite.y + ahead.y);
    sortAt(node.cart, Math.round(node.sprite.y) + (facing === "up" ? -1 : 1));
  }

  /** A customer's cart, as full as their basket and turned the way they go; its wheels turn while they walk. */
  private pushCart(node: CrewNode, walker: WalkerView, reducedMotion: boolean): void {
    if (!node.cart) return;
    const has = (walker as { cart?: boolean }).cart ?? true;
    node.cart.setVisible(has);
    if (!has) return;
    // The cart stays put while they glance about.
    const facing = walker.facing;
    const key = `cart_${fullness(walker.carrying)}_${facing}`;
    const moving = !reducedMotion && MOVING.has(walker.doing) && walker.stepMs > 0;
    if (key !== node.cartKey) {
      node.cartKey = key;
      node.cart.play({ key, repeat: -1 });
    }
    if (moving) {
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
