import * as Phaser from "phaser";
import {
  AIM_WINDOW_MS,
  DRAW_MS,
  LET_DOWN_MS,
  MAX_ARROWS,
  RIG_SPAN,
  SECOND_CHANCE_MS,
  STARTLE_MS,
  breathAt,
  drawAt,
  flightMsFor,
  markFor,
  quarryAt,
  quarryBeats,
  resolveArrow,
  resolveArrows,
  shakeAt,
  swayAt,
  windFor,
  type Arrow,
  type ArrowResult,
  type Miss,
  type ShotParams,
  type ShotResult,
} from "@/lib/stackacres/hunt-shot";
import { RIG_BOX, RigCanvas, drawQuarry } from "./quarry-rig";

/**
 * The shot, up close: the woods open out into a clearing and the animal he
 * stalked is living its life in the middle of it (lib/stackacres/hunt-shot.ts).
 *
 * Hold anywhere to draw, drag to aim, let go to loose. A finger never has to
 * cover the animal: on touch the aim moves with the drag rather than jumping
 * under it. A mouse aims where it points. The keyboard holds Use and steers with
 * the arrows.
 *
 * It fills the whole canvas and the map sleeps under it. Everything is drawn
 * here except the trees, which are the Deep Woods' own. The animal is the rig,
 * live, so its head comes down to feed and up again when something moves.
 *
 * It decides nothing the server does not check: it plays the same pure rules and
 * reports only what the hands did.
 */

export const HUNT_AIM_KEY = "stackacres-hunt-aim";
const WOODS = "hunt-woods";
const ASSETS = "/stackacres-td/areas/thicket";

/** What the line of help should say. */
export type AimCue = "ready" | "hold" | "steady" | "loose" | "tired" | "second" | "over";

export interface HuntAimOptions extends ShotParams {
  readonly antlers: boolean;
  /** The farm's hour, for the light. */
  readonly hour: number;
  readonly raining: boolean;
  readonly dpr: number;
  readonly reducedMotion: boolean;
  /** A free round at a straw deer: nothing is hunted. Shows where to aim. */
  readonly practice: boolean;
}

export interface HuntAimCallbacks {
  onCue?: (cue: AimCue, miss: Miss | null) => void;
  /** A finger came up on a drawn bow. For the sound. */
  onDraw?: () => void;
  onLoose?: () => void;
  onLanded?: (hit: boolean) => void;
  /** The arrows are spent or one landed. `arrows` is empty if it wandered off before a shot. */
  onResult?: (arrows: Arrow[], result: ShotResult) => void;
  /** The last of it has been seen: the view can close. */
  onDone?: () => void;
}

/** A breath before the clock starts, the same as the kitchen's. */
const READY_MS = 700;
const RESULT_MS = 1_150;

interface Light {
  readonly sky: readonly [string, string, string];
  readonly far: string;
  readonly mid: string;
  readonly ground: readonly [string, string, string, string];
  /** Laid over everything, and how much. */
  readonly wash: number;
  readonly washAlpha: number;
  readonly shafts: number;
}

const DAY: Light = {
  sky: ["#bfe3c8", "#93cfae", "#6bb18f"], far: "#4b8f7a", mid: "#2f6b5c",
  ground: ["#79b85a", "#5da24f", "#478a4a", "#336d47"], wash: 0xffe9a8, washAlpha: 0.05, shafts: 0.13,
};
const GOLD: Light = {
  sky: ["#ffe2a3", "#f7b878", "#d98a72"], far: "#a5686c", mid: "#5d4a5e",
  ground: ["#b2b04f", "#8a9a4a", "#5f7f49", "#3f6247"], wash: 0xff9b4a, washAlpha: 0.13, shafts: 0.2,
};
const NIGHT: Light = {
  sky: ["#4d6a94", "#34507c", "#253a63"], far: "#22365a", mid: "#1a2948",
  ground: ["#3f6f62", "#315a57", "#25474d", "#1a3340"], wash: 0x1b2a5c, washAlpha: 0.26, shafts: 0.05,
};

export function lightAt(hour: number): Light {
  if (hour >= 20 || hour < 5) return NIGHT;
  return hour < 8 || hour >= 17 ? GOLD : DAY;
}

/** Tree frames in the woods' own sheet: a trunk and the crown that goes over it. */
const TREES = [["f8_0", "f9_0"], ["f23_0", "f24_0"], ["f40_0", "f41_0"], ["f65_0", "f66_0"], ["f37_0", "f38_0"], ["f86_0", "f87_0"], ["f71_0", "f72_0"]] as const;
const LITTER = ["f30_0", "f32_0", "f46_0", "f49_0", "f64_0", "f81_0", "f84_0", "f101_0"] as const;

type Phase = "ready" | "aim" | "flight" | "done";

export class HuntAimScene extends Phaser.Scene {
  private readonly beats: ReturnType<typeof quarryBeats>;
  private readonly flightMs: number;
  private phase: Phase = "ready";
  /** Ms since the clock started. Below 0 is the breath before it. */
  private clock = -READY_MS;
  private startledMs: number | null = null;
  private arrows: Arrow[] = [];
  private flying: { arrow: Arrow; result: ArrowResult; from: { x: number; y: number } } | null = null;
  private pressedAt: number | null = null;
  /** Where he is aiming, in rig units. */
  private aim = { x: 0, y: 62 };
  private push = { x: 0, y: 0 };
  private drag: { x: number; y: number; aimX: number; aimY: number } | null = null;
  private cue: AimCue | null = null;
  private seconds = 0;
  /** Screen px per rig unit, and per rig pixel. */
  private unit = 3;
  private pixel = 3;
  private groundY = 0;
  private camX = 0;

  private rig!: RigCanvas;
  private rigTexture!: Phaser.Textures.CanvasTexture;
  private rigImage!: ImageData;
  private animal!: Phaser.GameObjects.Image;
  private shadow!: Phaser.GameObjects.Ellipse;
  private layers: { object: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject; x: number; depth: number }[] = [];
  private crowns: { image: Phaser.GameObjects.Image; phase: number }[] = [];
  private blades!: Phaser.GameObjects.Graphics;
  private bow!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private motes: { x: number; y: number; z: number; spin: number }[] = [];
  private air!: Phaser.GameObjects.Graphics;
  private flash!: Phaser.GameObjects.Rectangle;
  private tufts: { x: number; y: number; h: number; lean: number; tone: number }[] = [];

  constructor(
    private readonly options: HuntAimOptions,
    private readonly callbacks: HuntAimCallbacks = {},
  ) {
    super({ key: HUNT_AIM_KEY });
    this.beats = quarryBeats(options);
    this.flightMs = flightMsFor(options);
  }

  preload(): void {
    if (!this.textures.exists(WOODS)) this.load.atlas(WOODS, `${ASSETS}/props.png`, `${ASSETS}/props.json`);
  }

  create(): void {
    const { width: w, height: h } = this.scale;
    const near = Math.max(0, Math.min(100, this.options.stalk)) / 100;
    const span = RIG_SPAN[this.options.species];
    // A good stalk is a closer animal. Never so big that it outgrows a narrow phone.
    this.unit = (Math.min(w * 0.45, h * 0.42) / 104) * (0.78 + 0.34 * near) / span;
    this.pixel = Math.max(1, Math.round(this.unit / 1.15));
    this.groundY = Math.round(h * 0.68);
    const light = lightAt(this.options.hour);
    this.textures.get(WOODS).setFilter(Phaser.Textures.FilterMode.NEAREST);

    this.buildWoods(light, w, h);
    const box = RIG_BOX[this.options.species];
    const scale = this.unit / this.pixel;
    this.rig = new RigCanvas(Math.ceil(box.w * scale), Math.ceil(box.h * scale));
    const key = "hunt-live-rig";
    if (this.textures.exists(key)) this.textures.remove(key);
    this.rigTexture = this.textures.createCanvas(key, this.rig.w, this.rig.h)!;
    this.rigTexture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.rigImage = this.rigTexture.getContext().createImageData(this.rig.w, this.rig.h);
    this.shadow = this.add.ellipse(0, this.groundY, (this.options.species === "rabbit" ? 40 : 84) * this.unit, 11 * this.unit * span + 6, 0x140c1c, 0.34).setDepth(9);
    this.animal = this.add.image(0, this.groundY, key).setOrigin((box.left + box.middle) / box.w, 1).setScale(this.pixel).setDepth(10);

    this.blades = this.add.graphics().setDepth(20);
    this.air = this.add.graphics().setDepth(30);
    this.add.rectangle(0, 0, w, h, light.wash, light.washAlpha).setOrigin(0).setDepth(40);
    this.vignette(w, h);
    this.bow = this.add.graphics().setDepth(60);
    this.hud = this.add.graphics().setDepth(70);
    this.flash = this.add.rectangle(0, 0, w, h, 0xfff4d6, 0).setOrigin(0).setDepth(80);
    for (let i = 0; i < 26; i++) this.motes.push({ x: Math.random() * w, y: Math.random() * h, z: 0.4 + Math.random(), spin: Math.random() * 6 });

    this.camX = quarryAt(this.options, this.beats, 0, null).x * 0.7;
    this.aim = { x: this.camX, y: 74 * span };
    if (!this.options.reducedMotion) {
      this.cameras.main.fadeIn(260, 20, 12, 28);
      this.cameras.main.setZoom(1.12);
      this.tweens.add({ targets: this.cameras.main, zoom: 1, duration: 620, ease: "Cubic.easeOut" });
    }
    this.drawAll(0);
    this.say("ready");
  }

  /* ---------------------------------------------------------------- */
  /* The clearing                                                      */
  /* ---------------------------------------------------------------- */

  private far(object: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform, depth: number): void {
    this.layers.push({ object, x: object.x, depth });
  }

  private buildWoods(light: Light, w: number, h: number): void {
    const px = Math.max(2, this.pixel);
    const wide = Math.ceil((w * 1.6) / px);
    const back = this.painted("hunt-back", wide, Math.ceil(this.groundY / px) + 2, (ctx, cw, ch) => {
      bands(ctx, cw, ch, light.sky);
      ridge(ctx, cw, ch, light.far, 0.5, 34, 7);
      ridge(ctx, cw, ch, light.mid, 0.24, 46, 11);
    });
    this.far(this.add.image(w / 2, this.groundY + px, back).setOrigin(0.5, 1).setScale(px).setDepth(0), 0.22);
    const floor = this.painted("hunt-floor", wide, Math.ceil((h - this.groundY) / px) + 14, (ctx, cw, ch) => {
      bands(ctx, cw, ch, light.ground);
      speckle(ctx, cw, ch, light.ground);
    });
    const floorTop = this.groundY - 13 * px;
    this.far(this.add.image(w / 2, floorTop, floor).setOrigin(0.5, 0).setScale(px).setDepth(2), 1);

    // Trees stand in from both sides, bigger and closer to the edges, and leave the middle open to shoot across.
    const tree = (x: number, foot: number, size: number, depth: number, layer: number, tint: number) => {
      const [trunk, crown] = TREES[Math.floor(rand(x * 7 + foot) * TREES.length)];
      const flip = rand(x * 13) < 0.5;
      const root = this.add.image(x, foot, WOODS, trunk).setOrigin(0.5, 0.93).setScale(size).setFlipX(flip).setDepth(depth).setTint(tint);
      const top = this.add.image(x, foot, WOODS, crown).setOrigin(0.5, 0.93).setScale(size).setFlipX(flip).setDepth(depth + 0.1).setTint(tint);
      this.far(root, layer);
      this.far(top, layer);
      this.crowns.push({ image: top, phase: x });
    };
    const night = light === NIGHT;
    const gap = Math.max(w * 0.2, 60 * this.unit);
    for (let i = 0; i < 9; i++) tree(w / 2 + (i - 4) * w * 0.19 + (rand(i) - 0.5) * w * 0.1, this.groundY - 11 * px, px * (1.05 + rand(i + 3) * 0.3), 1, 0.45, night ? 0x3c5382 : 0x9fc7ad);
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const out = gap + (i >> 1) * w * 0.24 + rand(i + 20) * w * 0.08;
      tree(w / 2 + side * out, this.groundY - (5 - (i >> 1) * 1.5) * px, px * (1.7 + (i >> 1) * 0.35), 4 + (i >> 1), 0.75 + (i >> 1) * 0.08, night ? 0x6f86b8 : 0xffffff);
    }
    for (let i = 0; i < 22; i++) {
      const y = this.groundY + (rand(i + 60) * 0.9 - 0.1) * (h - this.groundY);
      const litter = this.add
        .image((rand(i + 40) - 0.15) * w * 1.3, y, WOODS, LITTER[i % LITTER.length])
        .setOrigin(0.5, 1).setScale(px * (0.9 + 0.7 * ((y - this.groundY) / h))).setDepth(y > this.groundY ? 12 : 8).setTint(night ? 0x6f86b8 : 0xffffff);
      this.far(litter, 1);
    }
    // Light coming down through the leaves.
    if (light.shafts > 0.02 && !this.options.raining) {
      const shafts = this.add.graphics().setDepth(11).setBlendMode(Phaser.BlendModes.ADD);
      for (let i = 0; i < 4; i++) {
        const x = w * (0.05 + i * 0.27);
        const wideAt = w * (0.05 + rand(i + 90) * 0.07);
        shafts.fillStyle(light === NIGHT ? 0x9db8ff : 0xfff0b0, light.shafts * (0.6 + rand(i + 91) * 0.4));
        shafts.fillPoints([{ x, y: -10 }, { x: x + wideAt, y: -10 }, { x: x + wideAt * 2.2 + w * 0.2, y: this.groundY + 20 }, { x: x + w * 0.2 - wideAt * 0.4, y: this.groundY + 20 }] as Phaser.Math.Vector2[], true);
      }
      this.far(shafts, 0.6);
    }
    for (let i = 0; i < 46; i++) {
      const front = i >= 26;
      this.tufts.push({
        x: rand(i + 200) * w * 1.24 - w * 0.12,
        y: front ? h + px * 3 : this.groundY + 4 + rand(i + 300) * (h - this.groundY) * 0.5,
        h: (front ? 34 + rand(i + 400) * 44 : 6 + rand(i + 400) * 8) * px * (front ? 0.62 : 0.8),
        lean: rand(i + 500) - 0.5,
        tone: front ? parseInt(light.ground[3].slice(1), 16) : parseInt(light.ground[i % 2 === 0 ? 0 : 2].slice(1), 16),
      });
    }
  }

  private painted(key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): string {
    if (this.textures.exists(key)) this.textures.remove(key);
    const texture = this.textures.createCanvas(key, w, h)!;
    paint(texture.getContext(), w, h);
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    return key;
  }

  /** The edges fall away into shade, so the eye goes to the clearing. */
  private vignette(w: number, h: number): void {
    const cells = 40;
    const key = this.painted("hunt-shade", cells, cells, (ctx) => {
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const d = Math.hypot((x + 0.5) / cells - 0.5, ((y + 0.5) / cells - 0.52) * 0.9) * 2;
          const a = Math.max(0, Math.min(0.62, (d - 0.72) * 1.05));
          ctx.fillStyle = `rgba(28,16,40,${a.toFixed(3)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    });
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.add.image(0, 0, key).setOrigin(0).setDisplaySize(w, h).setDepth(50);
  }

  /* ---------------------------------------------------------------- */
  /* Hands                                                             */
  /* ---------------------------------------------------------------- */

  /** A finger or the button went down, at CSS px. `mouse` aims where it points. */
  press(x: number, y: number, mouse: boolean): void {
    if (this.phase !== "aim" || this.pressedAt !== null) return;
    if (mouse) this.point(x, y);
    this.drag = mouse ? null : { x, y, aimX: this.aim.x, aimY: this.aim.y };
    this.hold();
  }

  /** The Use key: draws without aiming. */
  hold(): void {
    if (this.phase !== "aim" || this.pressedAt !== null) return;
    this.pressedAt = this.clock;
    this.callbacks.onDraw?.();
  }

  move(x: number, y: number, mouse: boolean): void {
    if (this.phase !== "aim" && this.phase !== "ready") return;
    if (mouse) {
      this.point(x, y);
      return;
    }
    if (!this.drag) return;
    const gain = (1.25 * this.options.dpr) / this.unit;
    this.setAim(this.drag.aimX + (x - this.drag.x) * gain, this.drag.aimY - (y - this.drag.y) * gain);
  }

  /** Steering from a stick or the arrow keys, each way -1 to 1. */
  setPush(push: { x: number; y: number } | null): void {
    this.push = push ?? { x: 0, y: 0 };
  }

  release(): void {
    this.drag = null;
    const pressed = this.pressedAt;
    this.pressedAt = null;
    if (pressed === null || this.phase !== "aim") return;
    const pressMs = Math.round(pressed);
    const releaseMs = Math.round(this.clock);
    // Eased the string back down: nothing loosed, nothing lost.
    if (releaseMs - pressMs < LET_DOWN_MS) return;
    const arrow: Arrow = { pressMs, releaseMs, x: round2(this.aim.x), y: round2(this.aim.y) };
    this.arrows.push(arrow);
    this.flying = { arrow, result: resolveArrow(this.options, this.beats, arrow, this.startledMs), from: { x: this.aim.x, y: this.aim.y } };
    this.phase = "flight";
    this.callbacks.onLoose?.();
    if (!this.options.reducedMotion) this.cameras.main.shake(70, 0.002);
  }

  /** The finger was taken away by the phone: the bow comes down, no arrow goes. */
  letDown(): void {
    this.drag = null;
    this.pressedAt = null;
  }

  private point(x: number, y: number): void {
    const { dpr } = this.options;
    this.setAim(this.camX + (x * dpr - this.scale.width / 2) / this.unit, (this.groundY - y * dpr) / this.unit);
  }

  private setAim(x: number, y: number): void {
    const span = RIG_SPAN[this.options.species];
    const reach = this.scale.width / 2 / this.unit;
    this.aim.x = Math.max(this.camX - reach, Math.min(this.camX + reach, x));
    this.aim.y = Math.max(-6 * span, Math.min(180 * span, y));
  }

  /* ---------------------------------------------------------------- */
  /* Each frame                                                        */
  /* ---------------------------------------------------------------- */

  override update(_time: number, delta: number): void {
    const dt = Math.min(delta, 100);
    this.seconds += dt / 1_000;
    if (this.phase !== "done") this.clock += dt;
    if (this.phase === "ready" && this.clock >= 0) {
      this.phase = "aim";
      this.say("hold");
    }
    if (this.push.x !== 0 || this.push.y !== 0) this.setAim(this.aim.x + this.push.x * dt * 0.085, this.aim.y - this.push.y * dt * 0.085);
    if (this.phase === "flight" && this.flying && this.clock >= this.flying.result.arriveMs) this.land(this.flying.result);
    if (this.phase === "aim") this.watchClock();
    this.drawAll(dt);
  }

  private watchClock(): void {
    const over = this.startledMs === null ? this.clock > AIM_WINDOW_MS + 600 : this.clock > this.startledMs + STARTLE_MS + SECOND_CHANCE_MS + 300;
    if (over) {
      this.finish(this.arrows.length > 0 ? resolveArrows(this.options, this.arrows) : { zone: "miss", score: 0, miss: null });
      return;
    }
    const held = this.pressedAt === null ? null : this.clock - this.pressedAt;
    if (held === null) this.say(this.startledMs === null ? "hold" : "second");
    else if (held < DRAW_MS) this.say("steady");
    else this.say(breathAt(held, this.options.level) > 0 ? "loose" : "tired");
  }

  private land(result: ArrowResult): void {
    this.flying = null;
    const hit = result.zone !== "miss";
    this.callbacks.onLanded?.(hit);
    if (!hit && this.arrows.length < MAX_ARROWS) {
      this.startledMs = result.arriveMs;
      this.phase = "aim";
      this.say("second", result.miss);
      return;
    }
    if (!hit) this.startledMs ??= result.arriveMs;
    this.finish(resolveArrows(this.options, this.arrows));
  }

  private finish(result: ShotResult): void {
    this.phase = "done";
    this.say("over");
    this.pressedAt = null;
    if (result.zone !== "miss") {
      // The moment is a flash of light and leaves. What comes after is not shown.
      if (this.options.reducedMotion) this.animal.setVisible(false);
      else {
        this.flash.setAlpha(0.85);
        this.tweens.add({ targets: this.flash, alpha: 0, duration: 620, ease: "Quad.easeOut" });
        this.tweens.add({ targets: [this.animal, this.shadow], alpha: 0, duration: 240 });
      }
    }
    this.callbacks.onResult?.(this.arrows, result);
    this.time.delayedCall(RESULT_MS, () => this.callbacks.onDone?.());
  }

  private say(cue: AimCue, miss: Miss | null = null): void {
    if (cue === this.cue && miss === null) return;
    this.cue = cue;
    this.callbacks.onCue?.(cue, miss);
  }

  /* ---------------------------------------------------------------- */
  /* Drawing                                                           */
  /* ---------------------------------------------------------------- */

  private toScreen(x: number, y: number): { x: number; y: number } {
    return { x: this.scale.width / 2 + (x - this.camX) * this.unit, y: this.groundY - y * this.unit };
  }

  private drawAll(dt: number): void {
    const { width: w } = this.scale;
    // After it is over the animal carries on for a moment, off out of the clearing.
    if (this.phase === "done") this.clock += dt;
    const at = quarryAt(this.options, this.beats, Math.max(0, this.clock), this.startledMs);
    const ease = this.options.reducedMotion ? 1 : 1 - Math.exp(-dt / 420);
    this.camX += (at.x * 0.72 - this.camX) * ease;
    for (const { object, x, depth } of this.layers) object.x = x - this.camX * this.unit * depth;
    const wind = windFor(this.options.seed);
    const breeze = this.options.reducedMotion ? 0 : 1;
    for (const { image, phase } of this.crowns) image.setX(image.x + Math.round((Math.sin(this.seconds * 1.3 + phase) * 1.2 + wind * 1.6) * breeze) * (image.scaleX * 0.5));

    const gone = at.act === "gone";
    const bounding = at.act === "startle" || (gone && this.startledMs !== null);
    drawQuarry(
      this.rig,
      this.options.species,
      {
        stride: at.act === "walk" || at.act === "listen" || gone ? (this.seconds * (at.act === "listen" ? 0.35 : 1.05)) % 1 : null,
        bound: bounding ? (at.act === "startle" ? at.through : at.through) : null,
        head: at.head,
        alarm: at.act === "startle" || at.act === "listen" ? 1 : at.act === "look" ? 0.45 : 0,
        t: this.options.reducedMotion ? 0 : this.seconds,
        antlers: this.options.antlers,
      },
      this.unit / this.pixel,
    );
    this.rigImage.data.set(this.rig.bytes);
    this.rigTexture.getContext().putImageData(this.rigImage, 0, 0);
    this.rigTexture.refresh();
    const here = this.toScreen(at.x, 0);
    const box = RIG_BOX[this.options.species];
    const origin = (box.left + box.middle) / box.w;
    this.animal.setFlipX(at.facing < 0).setOrigin(at.facing < 0 ? 1 - origin : origin, 1).setPosition(Math.round(here.x), here.y + this.pixel);
    this.shadow.setPosition(here.x, here.y).setScale(bounding ? 0.7 : 1);

    this.drawGrass(wind, breeze);
    this.drawAir(wind, dt, breeze, w);
    this.drawBow();
    this.drawHud(at);
  }

  private drawGrass(wind: number, breeze: number): void {
    const g = this.blades;
    g.clear();
    const px = Math.max(2, this.pixel);
    for (const [i, tuft] of this.tufts.entries()) {
      const layer = i >= 26 ? 1.35 : 1;
      const x = tuft.x - this.camX * this.unit * layer;
      const lean = (wind * 0.34 + Math.sin(this.seconds * 1.7 + tuft.x) * 0.07 * breeze + tuft.lean * 0.3) * tuft.h;
      for (let blade = -1; blade <= 1; blade++) {
        const base = x + blade * px * (i >= 26 ? 2.4 : 1.1);
        g.fillStyle(tuft.tone, 1);
        g.fillTriangle(base - px * (i >= 26 ? 1.2 : 0.7), tuft.y, base + px * (i >= 26 ? 1.2 : 0.7), tuft.y, base + lean + blade * px * 1.6, tuft.y - tuft.h * (blade === 0 ? 1 : 0.72));
      }
    }
  }

  /** Pollen, leaves or rain on the wind: the thing to read before loosing. */
  private drawAir(wind: number, dt: number, breeze: number, w: number): void {
    const g = this.air;
    g.clear();
    const h = this.scale.height;
    const { dpr } = this.options;
    const raining = this.options.raining;
    for (const [i, m] of this.motes.entries()) {
      m.spin += dt * 0.004;
      m.x += wind * m.z * dt * 0.11 * dpr * breeze;
      m.y += (raining ? 0.9 : 0.018) * m.z * dt * dpr * breeze;
      if (m.x < -12) m.x += w + 24;
      if (m.x > w + 12) m.x -= w + 24;
      if (m.y > h * 0.96) m.y -= h;
      if (raining) {
        g.lineStyle(dpr, 0xcfe3f2, 0.35);
        g.lineBetween(m.x, m.y, m.x + wind * 9 * dpr, m.y + 12 * dpr);
      } else if (i % 3 === 0) {
        const s = Math.max(2, this.pixel) * (0.8 + m.z * 0.5);
        g.fillStyle(i % 2 === 0 ? 0xe9a24d : 0xb8cf5c, 0.95);
        const flip = Math.abs(Math.sin(m.spin * 2));
        g.fillRect(m.x, m.y + Math.sin(m.spin) * 10, s * 2, Math.max(1, s * (0.4 + flip)));
      } else {
        g.fillStyle(0xfff4c8, 0.5);
        g.fillRect(m.x, m.y + Math.sin(m.spin) * 8, dpr * 1.6 * m.z, dpr * 1.6 * m.z);
      }
    }
  }

  /** The bow in his hands at the bottom of the view: limbs bending as the string comes back, the arrow lying on the aim. */
  private drawBow(): void {
    const g = this.bow;
    g.clear();
    const { width: w, height: h } = this.scale;
    const { dpr } = this.options;
    const held = this.pressedAt === null ? 0 : this.clock - this.pressedAt;
    const drawn = this.pressedAt === null ? 0 : drawAt(held);
    // Sized by the short side of a phone held either way, so it never stands in front of the animal.
    const s = Math.min(w / 390, h / 640);
    const target = this.toScreen(this.aim.x, this.aim.y);
    const gx = w / 2 + (target.x - w / 2) * 0.3 - 26 * s;
    const gy = h * 0.905 + (target.y - h * 0.5) * 0.07;
    const cant = -0.42;
    const cos = Math.cos(cant);
    const sin = Math.sin(cant);
    const at = (x: number, y: number) => ({ x: gx + (x * cos - y * sin) * s, y: gy + (x * sin + y * cos) * s });
    const long = this.options.weapon === "longbow" ? 1.14 : 1;
    // Limbs, tip to grip to tip, bending further back the more it is drawn.
    const tip = 158 * long;
    const limb: { x: number; y: number }[] = [];
    for (let i = -14; i <= 14; i++) {
      const t = i / 14;
      const curve = -30 + (34 + drawn * 26) * t * t * (1 + 0.35 * t * t);
      limb.push(at(curve + (Math.abs(t) > 0.86 ? -(Math.abs(t) - 0.86) * 60 : 0), t * tip * (1 - drawn * 0.06)));
    }
    const line = (points: { x: number; y: number }[], width: number, colour: number) => {
      g.lineStyle(width, colour, 1);
      g.strokePoints(points as Phaser.Math.Vector2[], false, false);
    };
    const nockRest = at(10, 0);
    const nock = { x: nockRest.x + (w * 0.5 + 60 * s - nockRest.x) * drawn * 0.85, y: nockRest.y + 58 * s * drawn };
    // The string, behind the limbs.
    g.lineStyle(Math.max(1, 1.6 * dpr), 0xf1e3c4, 0.95);
    g.lineBetween(limb[0].x, limb[0].y, nock.x, nock.y);
    g.lineBetween(limb[limb.length - 1].x, limb[limb.length - 1].y, nock.x, nock.y);
    line(limb, 13 * s, 0x2b1d33);
    line(limb, 9 * s, 0x7c4a35);
    line(limb.map((p) => ({ x: p.x - 1.6 * s, y: p.y - 1.2 * s })), 3.6 * s, 0xb9773f);
    line(limb.slice(11, 18), 13 * s, 0x2b1d33);
    line(limb.slice(11, 18), 10 * s, 0x4c3344);
    if (this.phase === "flight" || this.phase === "done") {
      if (this.flying) this.drawFlight(g, s);
      return;
    }
    // The arrow, from the string through the grip toward what he is aiming at.
    const rest = at(-24, -4);
    const ux = target.x - nock.x;
    const uy = target.y - nock.y;
    const len = Math.hypot(ux, uy) || 1;
    const reach = Math.hypot(rest.x - nock.x, rest.y - nock.y) + 74 * s;
    const head = { x: nock.x + (ux / len) * reach, y: nock.y + (uy / len) * reach };
    arrowAt(g, nock, head, s);
  }

  private drawFlight(g: Phaser.GameObjects.Graphics, s: number): void {
    const { arrow, result } = this.flying!;
    const t = Math.max(0, Math.min(1, (this.clock - arrow.releaseMs) / this.flightMs));
    const from = { x: this.scale.width / 2, y: this.scale.height * 0.8 };
    const to = this.toScreen(result.x, result.y);
    const point = (k: number) => {
      const eased = 1 - (1 - k) * (1 - k);
      return { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased - Math.sin(Math.PI * k) * 14 * s };
    };
    const head = point(t);
    const tail = point(Math.max(0, t - 0.22));
    arrowAt(g, tail, head, s * (1 - 0.72 * t));
    g.lineStyle(2 * s * (1 - t), 0xfff4d6, 0.5);
    g.lineBetween(tail.x, tail.y, point(Math.max(0, t - 0.5)).x, point(Math.max(0, t - 0.5)).y);
  }

  private drawHud(at: ReturnType<typeof quarryAt>): void {
    const g = this.hud;
    g.clear();
    const { dpr } = this.options;
    if (this.phase === "done" || this.phase === "flight") return;
    const held = this.pressedAt === null ? null : this.clock - this.pressedAt;
    const mark = markFor(this.options);
    // Where the heart is: plain to see in practice and with easy aim, a hint of it otherwise.
    const show = this.options.practice || this.options.assist ? 0.5 : held !== null ? 0.2 : 0;
    if (show > 0 && at.act !== "gone") {
      const c = this.toScreen(at.x + mark.x * at.facing, mark.y);
      g.lineStyle(1.5 * dpr, 0xfff4d6, show);
      g.strokeEllipse(c.x, c.y, mark.rx * 2 * this.unit, mark.ry * 2 * this.unit, 32);
    }
    // The point: where the arrowhead really is. The ring closes on it as the bow steadies and opens as the arms go.
    const shake = held === null ? 1.15 : shakeAt(held, this.options.level);
    const sway = held === null ? { x: 0, y: 0 } : swayAt(this.options, this.clock, held);
    const p = this.toScreen(this.aim.x + sway.x, this.aim.y + sway.y);
    const ready = held !== null && held >= DRAW_MS;
    const breath = held === null ? 1 : breathAt(held, this.options.level);
    const colour = !ready ? 0xfff4d6 : breath > 0.3 ? 0xf6d365 : breath > 0 ? 0xf0a044 : 0xe5553f;
    const ring = (9 + 17 * shake) * dpr;
    g.lineStyle(4 * dpr, 0x2b1d33, 0.55).strokeCircle(p.x, p.y, ring);
    g.lineStyle(2 * dpr, colour, 0.35).strokeCircle(p.x, p.y, ring);
    // Breath runs round the ring.
    const turn = held === null ? 1 : ready ? breath : drawAt(held);
    g.lineStyle(2.4 * dpr, colour, 1);
    g.beginPath();
    g.arc(p.x, p.y, ring, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, turn), false, 0.02);
    g.strokePath();
    g.fillStyle(0x2b1d33, 0.8).fillCircle(p.x, p.y, 3.4 * dpr);
    g.fillStyle(colour, 1).fillCircle(p.x, p.y, 2.2 * dpr);

    this.drawWindMark(g);
  }

  /** Which way it blows and how hard, one to three chevrons. */
  private drawWindMark(g: Phaser.GameObjects.Graphics): void {
    const { dpr } = this.options;
    const wind = windFor(this.options.seed);
    const count = Math.abs(wind) > 0.74 ? 3 : Math.abs(wind) > 0.42 ? 2 : 1;
    const way = wind > 0 ? 1 : -1;
    const cx = this.scale.width / 2;
    // Clear of the line of help on a phone held sideways.
    const cy = Math.max(this.scale.height * 0.19, 118 * dpr);
    for (let i = 0; i < count; i++) {
      const x = cx + way * (i - (count - 1) / 2) * 13 * dpr + Math.sin(this.seconds * 4 - i * 0.7) * 1.5 * dpr * way;
      const arrow = [{ x: x - way * 4 * dpr, y: cy - 7 * dpr }, { x: x + way * 4 * dpr, y: cy }, { x: x - way * 4 * dpr, y: cy + 7 * dpr }] as Phaser.Math.Vector2[];
      g.lineStyle(6 * dpr, 0x2b1d33, 0.6).strokePoints(arrow);
      g.lineStyle(3 * dpr, 0xfff4d6, 1).strokePoints(arrow);
    }
  }
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** A fixed scatter, so the clearing is the same one while it is looked at. */
function rand(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43_758.5453;
  return v - Math.floor(v);
}

function arrowAt(g: Phaser.GameObjects.Graphics, tail: { x: number; y: number }, head: { x: number; y: number }, s: number): void {
  const dx = head.x - tail.x;
  const dy = head.y - tail.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const tri = (cx: number, cy: number, long: number, wide: number, colour: number) => {
    g.fillStyle(colour, 1);
    g.fillTriangle(cx + ux * long, cy + uy * long, cx - uy * wide, cy + ux * wide, cx + uy * wide, cy - ux * wide);
  };
  g.lineStyle(Math.max(1, 6.4 * s), 0x2b1d33, 1).lineBetween(tail.x, tail.y, head.x, head.y);
  g.lineStyle(Math.max(1, 3.6 * s), 0xd9b27a, 1).lineBetween(tail.x, tail.y, head.x, head.y);
  // Fletching.
  for (const side of [1, -1]) {
    g.fillStyle(0x2b1d33, 1).fillTriangle(tail.x + ux * 30 * s, tail.y + uy * 30 * s, tail.x - uy * 9.5 * s * side, tail.y + ux * 9.5 * s * side, tail.x + ux * 4 * s, tail.y + uy * 4 * s);
    g.fillStyle(side === 1 ? 0xe5553f : 0xc23f45, 1).fillTriangle(tail.x + ux * 26 * s, tail.y + uy * 26 * s, tail.x + ux * 1.5 * s - uy * 7 * s * side, tail.y + uy * 1.5 * s + ux * 7 * s * side, tail.x + ux * 5 * s, tail.y + uy * 5 * s);
  }
  tri(head.x - ux * 2 * s, head.y - uy * 2 * s, 19 * s, 8 * s, 0x2b1d33);
  tri(head.x, head.y, 13 * s, 5 * s, 0xcfd6dd);
}

/** The colours run together over a dozen flat steps with a dithered seam between, the way the rest of the art shades. */
function bands(ctx: CanvasRenderingContext2D, w: number, h: number, colours: readonly string[]): void {
  const steps = 13;
  const part = (colour: string, at: number) => parseInt(colour.slice(at, at + 2), 16);
  const colourAt = (i: number): string => {
    const t = (i / (steps - 1)) * (colours.length - 1);
    const a = colours[Math.floor(t)];
    const b = colours[Math.min(colours.length - 1, Math.floor(t) + 1)];
    const [r, g, blue] = [1, 3, 5].map((at) => Math.round(part(a, at) + (part(b, at) - part(a, at)) * (t % 1)));
    return `rgb(${r},${g},${blue})`;
  };
  const each = h / steps;
  for (let i = 0; i < steps; i++) {
    ctx.fillStyle = colourAt(i);
    const top = Math.floor(i * each);
    ctx.fillRect(0, top, w, Math.ceil(each) + 1);
    if (i === 0) continue;
    for (let row = 1; row <= 3; row++) for (let x = row % 2; x < w; x += row + 1) ctx.fillRect(x, top - row, 1, 1);
  }
}

/** A line of far pines, tips and all. */
function ridge(ctx: CanvasRenderingContext2D, w: number, h: number, colour: string, up: number, tall: number, every: number): void {
  ctx.fillStyle = colour;
  const base = Math.floor(h * (1 - up * 0.55));
  ctx.fillRect(0, base, w, h - base);
  for (let x = -every, i = 0; x < w + every; x += every, i++) {
    const height = tall * (0.62 + rand(i + every) * 0.5);
    const half = every * (0.7 + rand(i + 5) * 0.4);
    for (let y = 0; y < height; y++) {
      // Stepped tiers, wider toward the foot.
      const tier = (y % 7) / 7;
      const reach = Math.floor((y / height) * half + tier * 2.4);
      ctx.fillRect(Math.floor(x + rand(i) * 4) - reach, base - Math.floor(height) + y, reach * 2 + 1, 1);
    }
  }
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, ground: readonly string[]): void {
  for (let i = 0; i < w * h * 0.035; i++) {
    const x = Math.floor(rand(i * 1.7) * w);
    const y = Math.floor(rand(i * 2.3 + 9) * h);
    const band = Math.min(ground.length - 1, Math.floor((y / h) * ground.length));
    ctx.fillStyle = ground[rand(i + 3) < 0.55 ? Math.max(0, band - 1) : Math.min(ground.length - 1, band + 1)];
    ctx.fillRect(x, y, 1 + Math.floor(rand(i + 11) * 3), 1);
  }
}

/** Opens the shot over a running game. A second call replaces the first. */
export function launchHuntAim(game: Phaser.Game, options: HuntAimOptions, callbacks: HuntAimCallbacks): HuntAimScene {
  if (game.scene.getScene(HUNT_AIM_KEY)) game.scene.remove(HUNT_AIM_KEY);
  const scene = new HuntAimScene(options, callbacks);
  game.scene.add(HUNT_AIM_KEY, scene, true);
  return scene;
}

