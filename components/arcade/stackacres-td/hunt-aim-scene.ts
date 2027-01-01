import * as Phaser from "phaser4";
import {
  AIM_REACH,
  AIM_WINDOW_MS,
  BOLT_MS,
  CALL_REACTION_MS,
  DRAW_MS,
  HOLD_MARKS,
  MAX_ARROWS,
  RAISE_MS,
  SECOND_CHANCE_MS,
  STARTLE_MS,
  aimDeadline,
  breathAt,
  clearingHalfWidth,
  driftAt,
  dropAt,
  markFor,
  frameFor,
  spriteOf,
  quarryAt,
  quarryBeats,
  rangeFor,
  resolveArrow,
  resolveArrows,
  swayAt,
  windFor,
  type Arrow,
  type ArrowResult,
  type ShotParams,
  type ShotResult,
} from "@/lib/stackacres/hunt-shot";
import { MISS_WORDS, type Miss } from "@/lib/stackacres/hunt-words";
import { SPRITES } from "@/lib/stackacres/hunt-sprites";
import { smoothstep } from "@/lib/stackacres/maths";

/*
 * The shot, through a scope (lib/stackacres/hunt-shot.ts).
 *
 * The whole canvas becomes the clearing the stalk ended at. He sees it with his
 * own eyes first, rifle low, then raises the scope: the same clearing, three
 * times as big, inside a ring of black. Drag to aim, hold a breath, fire.
 *
 * Everything in the clearing is placed in art pixels of the animal, x from the
 * middle and y up from its feet, so a yard further off makes all of it smaller
 * together. The reticle's marks are at fixed places on the screen for the same
 * reason a real one's are: an angle is an angle at any range.
 *
 * A bow has no scope. He stays on his own eyes, nearer the animal: hold to draw,
 * drag the pins, let go to loose.
 */

const HUNT_AIM_KEY = "stackacres-hunt-aim";

export type AimCue = "second" | "over";

export interface HuntAimOptions extends ShotParams {
  /** Farm hour, 0 to 23, for the light. */
  hour: number;
  raining: boolean;
  dpr: number;
  reducedMotion: boolean;
  /** Practice shows both the lungs and the projected impact. */
  practice: boolean;
  /** The first shot can't go before this, on a hunt only just begun. */
  holdMs?: number;
}

export interface HuntAimCallbacks {
  onCall?: () => void;
  onCue?: (cue: AimCue, miss: Miss | null) => void;
  /** He takes a breath and holds it. */
  onDraw?: () => void;
  /** The rifle goes off. */
  onLoose?: () => void;
  onLanded?: (hit: boolean) => void;
  /** Every shot fired, once the last one is settled. None if it simply wandered off. */
  onResult?: (arrows: Arrow[], result: ShotResult) => void;
  /** The view is finished with; the shell brings the map back. */
  onDone?: () => void;
  /** He lowered the rifle without firing: back to the stalk. */
  onBack?: () => void;
}

const ART = "/stackacres-td/hunting";
const QUARRY = "hunt-quarry";
const PROPS = "hunt-props";
const TREES = "hunt-trees";
const RIFLE = "hunt-rifle";
const BOW = "hunt-bow";
/** Screen px per art px with a bow, at one yard. */
const BOW_SCALE = 0.12;
/** The Use key's draw, which has no finger of its own. */
const KEY_DRAW = -1;

/** How much closer the scope brings it. */
const ZOOM = 3.2;
/** Screen px per art px through the scope, at one yard. */
const SCOPE_SCALE = 0.635;
const SCOPE_MS = 170;
const TAKE_BREATH_AGAIN_MS = 900;
/** How long the clearing stays up after the last shot. */
const HIT_MS = 2_800;
const GONE_MS = 1_700;
const WORDS_MS = 2_400;
/** How much of a finger's travel the crosshair takes. */
const DRAG = 0.6;

interface Light {
  sky: readonly string[];
  far: string;
  mid: string;
  ground: readonly string[];
  wash: number;
  washAlpha: number;
  /** Laid on everything that stands in the clearing. */
  tint: number;
}

const DAY: Light = {
  sky: ["#8fc7de", "#b7dfe0", "#e8efd2"], far: "#7ba79a", mid: "#4f8474",
  ground: ["#7f9c56", "#6a8a4c", "#557544", "#3f5c3a"], wash: 0xffffff, washAlpha: 0, tint: 0xffffff,
};
const GOLD: Light = {
  sky: ["#8a86b8", "#d99a8c", "#f6c98a"], far: "#8d7a86", mid: "#5d6560",
  ground: ["#8e8b52", "#7a7847", "#62603f", "#454534"], wash: 0xff9a4d, washAlpha: 0.1, tint: 0xffdcb0,
};
const NIGHT: Light = {
  sky: ["#1c2a4c", "#26406a", "#3d5c80"], far: "#22365a", mid: "#1a2948",
  ground: ["#2f5452", "#27484a", "#1f3a42", "#172c38"], wash: 0x1b2a5c, washAlpha: 0.22, tint: 0x8297cc,
};

function lightAt(hour: number): Light {
  if (hour >= 20 || hour < 5) return NIGHT;
  return hour < 8 || hour >= 17 ? GOLD : DAY;
}

type Role = "aim" | "breath";

interface Button {
  x: number;
  y: number;
  r: number;
  label: Phaser.GameObjects.Text;
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
  colour: number;
  spin: number;
}

/** The practice ring in screen coordinates, relative to the bow pin or centre of the glass. */
export function practiceImpact(origin: { x: number; y: number }, weapon: ShotParams["weapon"], range: number, wind: number, scale: number) {
  return {
    x: origin.x + driftAt(weapon, wind, range) * scale,
    y: origin.y + dropAt(weapon, range) * scale,
  };
}

/** Cap the magnification of close encounters so even a buck at the edge
 * stays in view and the bow can reach it on a narrow phone. */
export function bowScale(params: ShotParams, width: number, height: number): number {
  const natural = Math.min(height, width * 0.62) * BOW_SCALE / rangeFor(params);
  return Math.min(natural, width * 0.46 / clearingHalfWidth(params, SPRITES[spriteOf(params)].w));
}

export class HuntAimScene extends Phaser.Scene {
  private readonly beats: ReturnType<typeof quarryBeats>;
  private readonly range: number;
  private readonly light: Light;
  private phase: "live" | "flight" | "done" = "live";
  /** Ms since the view opened. The rules are played on this. */
  private clock = 0;
  private doneAt = 0;
  private startledMs: number | null = null;
  private arrows: Arrow[] = [];
  private flying: ArrowResult | null = null;
  private hit = false;
  /** Where it broke into a run after a wound or the last miss. */
  private bolting: { x: number; away: 1 | -1 } | null = null;
  private leaving = false;
  /** When the bolt is closed again. */
  private readyAt = RAISE_MS;
  private scoped = false;
  /** 0 with the rifle low, 1 with the eye to the scope. */
  private eye = 0;
  private breathSince: number | null = null;
  private breathAfter = 0;
  /** Where he is holding the crosshair, in art px. */
  private aim = { x: 0, y: 55 };
  private push = { x: 0, y: 0 };
  private kick = { x: 0, y: 0 };
  private readonly pointers = new Map<number, { role: Role; x: number; y: number }>();
  private mouseAt: { x: number; y: number } | null = null;
  private words: { miss: Miss; until: number } | null = null;
  private seconds = 0;
  /** Screen px per art px with the rifle low, and through the scope. */
  private unit = 1;
  private scale2 = 3;
  private groundY = 0;
  private readonly bow: boolean;
  /** The finger or key on the bowstring, and 0 slack to 1 drawn. */
  private drawId: number | null = null;
  /** Where the pins were before this draw dragged them. */
  private drawnFrom = { x: 0, y: 0 };
  private pull = 0;
  private pins!: Phaser.GameObjects.Graphics;

  private world!: Phaser.GameObjects.Layer;
  private view!: Phaser.GameObjects.Layer;
  private eyes!: Phaser.Cameras.Scene2D.Camera;
  private animal!: Phaser.GameObjects.Image;
  private shadow!: Phaser.GameObjects.Ellipse;
  private markRing!: Phaser.GameObjects.Graphics;
  private bits!: Phaser.GameObjects.Graphics;
  private leaves!: Phaser.GameObjects.Graphics;
  private readonly leafList: { x: number; y: number; z: number; spin: number }[] = [];
  private readonly puffs: Bit[] = [];
  private readonly brass: Bit[] = [];
  private readonly smoke: Bit[] = [];
  private swayers: { image: Phaser.GameObjects.Image; phase: number; reach: number }[] = [];
  private rain!: Phaser.GameObjects.Graphics;
  private shade!: Phaser.GameObjects.Image;
  private lens!: Phaser.GameObjects.Image;
  private reticle!: Phaser.GameObjects.Graphics;
  private readout!: Phaser.GameObjects.Graphics;
  private yards!: Phaser.GameObjects.Text;
  private marks: Phaser.GameObjects.Text[] = [];
  private said!: Phaser.GameObjects.Text;
  private held!: Phaser.GameObjects.Image;
  private hands!: Phaser.GameObjects.Graphics;
  private scopeButton!: Button;
  private fireButton!: Button;
  private breathButton!: Button;
  private callMs?: number;
  private callButton!: Button;
  private lowerButton!: Button;
  private flash!: Phaser.GameObjects.Rectangle;

  constructor(
    private readonly options: HuntAimOptions,
    private readonly callbacks: HuntAimCallbacks = {},
  ) {
    super({ key: HUNT_AIM_KEY });
    this.beats = quarryBeats(options);
    this.range = rangeFor(options);
    this.bow = options.weapon === "bow";
    if (this.bow) this.aim.y = 25;
    this.light = lightAt(options.hour);
  }

  preload(): void {
    if (!this.textures.exists(QUARRY)) this.load.atlas(QUARRY, `${ART}/quarry.png`, `${ART}/quarry.json`);
    if (!this.textures.exists(PROPS)) this.load.atlas(PROPS, `${ART}/props.png`, `${ART}/props.json`);
    if (!this.textures.exists(TREES)) this.load.atlas(TREES, `${ART}/trees.png`, `${ART}/trees.json`);
    const [held, file] = this.bow ? [BOW, "bow"] : [RIFLE, "rifle"];
    if (!this.textures.exists(held)) this.load.image(held, `${ART}/${file}.png`);
  }

  create(): void {
    const { width: w, height: h } = this.scale;
    for (const key of [QUARRY, PROPS, TREES, this.bow ? BOW : RIFLE]) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    // A scope zooms from `unit` to `scale2`. A bow stays on his own eyes, so the two are one.
    this.scale2 = this.bow ? bowScale(this.options, w, h) : Math.min(h, w * 0.62) * SCOPE_SCALE / this.range;
    this.unit = this.bow ? this.scale2 : this.scale2 / ZOOM;
    this.groundY = Math.round(h * 0.68);
    this.world = this.add.layer();
    this.view = this.add.layer();

    this.buildClearing(w, h);
    this.buildView(w, h);
    this.eyes = this.cameras.add(0, 0, w, h);
    this.cameras.main.ignore(this.view);
    this.eyes.ignore(this.world);

    const keys = (event: KeyboardEvent) => {
      if (event.code === "KeyC" && event.type === "keydown" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) this.whistle();
      if (event.key !== "Shift") return;
      if (event.type === "keydown") this.startBreath();
      else this.endBreath();
    };
    window.addEventListener("keydown", keys);
    window.addEventListener("keyup", keys);
    const unbind = () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("keyup", keys);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unbind);
    this.events.once(Phaser.Scenes.Events.DESTROY, unbind);

    if (!this.options.reducedMotion) {
      this.cameras.main.fadeIn(260, 12, 8, 18);
      this.eyes.fadeIn(260, 12, 8, 18);
    }
    this.drawAll(0);
  }

  /* ---------------------------------------------------------------- */
  /* The clearing                                                      */
  /* ---------------------------------------------------------------- */

  private toX(x: number): number {
    return this.scale.width / 2 + x * this.unit;
  }

  private toY(y: number): number {
    return this.groundY - y * this.unit;
  }

  /** Stands a prop or tree on the ground at screen x, its foot at screen y. */
  private stand(atlas: string, frame: string, x: number, y: number, size: number, depth: number, tint: number = this.light.tint): Phaser.GameObjects.Image {
    const image = this.add.image(x, y, atlas, frame).setOrigin(0.5, 1).setScale(size).setDepth(depth).setTint(tint);
    this.world.add(image);
    return image;
  }

  private buildClearing(w: number, h: number): void {
    const { light } = this;
    const seed = Math.abs(Math.trunc(this.options.seed)) % 997;
    const roll = (n: number) => rand(n + seed);
    const px = Math.max(2, Math.round(h / 390));
    const horizon = this.toY(46);
    const wide = w * 1.7;

    const sky = this.painted("hunt-sky", Math.ceil(wide / px), Math.ceil(horizon / px) + 2, (ctx, cw, ch) => {
      bands(ctx, cw, ch, light.sky);
      ridge(ctx, cw, ch, light.far, 0.42, ch * 0.24, 9, seed);
      ridge(ctx, cw, ch, light.mid, 0.2, ch * 0.3, 13, seed + 31);
    });
    this.world.add(this.add.image(w / 2, horizon + px, sky).setOrigin(0.5, 1).setScale(px).setDepth(0));
    const floor = this.painted("hunt-floor", Math.ceil(wide / px), Math.ceil((h * 1.15 - horizon) / px), (ctx, cw, ch) => {
      bands(ctx, cw, ch, light.ground);
      speckle(ctx, cw, ch, light.ground);
    });
    this.world.add(this.add.image(w / 2, horizon, floor).setOrigin(0.5, 0).setScale(px).setDepth(1));

    // Two ranks of woods behind, the further one paler and higher up the ground.
    const kinds = ["pine", "fir", "oak", "fir", "pine", "birch"] as const;
    const rank = (foot: number, size: number, apart: number, tint: number, depth: number, salt: number) => {
      const step = apart * size;
      for (let i = 0, x = w / 2 - wide / 2; x < w / 2 + wide / 2; i++, x += step * (0.75 + roll(i + salt) * 0.6)) {
        const kind = kinds[Math.floor(roll(i * 7 + salt) * kinds.length)];
        const image = this.stand(TREES, kind, x, this.toY(foot + roll(i + salt + 3) * 5), size * (0.85 + roll(i + salt + 5) * 0.3), depth, tint);
        image.setFlipX(roll(i + salt + 9) < 0.5);
      }
    };
    const least = h / 900;
    rank(46, Math.max(least, this.unit * 0.55), 52, mixTint(light.tint, light.mid, 0.55), 2, 100);
    rank(30, Math.max(least * 1.3, this.unit * 0.8), 92, mixTint(light.tint, light.mid, 0.25), 3, 200);

    // Cover behind the animal.
    const behind = ["shrub", "fern", "bush", "boulder", "berries", "log", "stump", "sapling", "tuft"] as const;
    const span = wide / this.unit;
    for (let i = 0; i < 26; i++) {
      const x = w / 2 + (roll(i + 300) - 0.5) * wide;
      this.stand(PROPS, behind[Math.floor(roll(i + 340) * behind.length)], x, this.toY(12 + roll(i + 380) * 17), this.unit * (0.42 + roll(i + 420) * 0.16), 4 + roll(i + 380) * -0.5);
    }

    // A tall tree each side to frame it, clear of where the animal can walk.
    const near = Math.max(this.unit * 1.5, (h * 0.86) / 200);
    const out = Math.max(w * 0.42, 215 * this.unit);
    for (const [side, kind] of [[-1, "fir"], [1, roll(500) < 0.5 ? "oak" : "pine"]] as const) {
      const tree = this.stand(TREES, kind, w / 2 + side * (out + roll(501 + side) * w * 0.05), this.toY(-6), near, 6);
      this.swayers.push({ image: tree, phase: side * 2.1, reach: 1.4 });
    }

    this.shadow = this.add.ellipse(this.toX(0), this.groundY, 60 * this.unit, 9 * this.unit, 0x140c1c, 0.3).setDepth(9);
    this.animal = this.add.image(this.toX(0), this.groundY, QUARRY, `${this.kind()}/graze2`).setOrigin(0.5, 1).setScale(this.unit).setDepth(10).setTint(light.tint);
    this.world.add([this.shadow, this.animal]);

    // Grass in front, low enough to stand in front of the hooves and no more. Lower and nearer for a rabbit,
    // which the same clump would swallow.
    const small = SPRITES[spriteOf(this.options)].h < 40;
    const [drop, short] = small ? [6, 0.5] : [2, 1];
    for (let i = 0; i < 44; i++) {
      const x = w / 2 + ((roll(i + 600) - 0.5) * span * this.unit) / 1.2;
      const front = roll(i + 640);
      const frame = front > 0.9 ? "flowers" : front > 0.45 ? "tuft" : "grass";
      const image = this.stand(PROPS, frame, x, this.toY(-drop - roll(i + 680) * 34), this.unit * (frame === "grass" ? 0.3 : 0.34) * short, 12 + roll(i + 680) * 2);
      this.swayers.push({ image, phase: x, reach: 0.8 });
    }
    // Big clumps right at his feet, out at the sides.
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = w / 2 + side * w * (0.2 + (i >> 1) * 0.11 + roll(i + 700) * 0.05);
      const image = this.stand(PROPS, "grass", x, h + 6, (h / 780) * (2 + roll(i + 720)), 16, mixTint(light.tint, "#2c3c2c", 0.35));
      this.swayers.push({ image, phase: x, reach: 2.4 });
    }

    this.leaves = this.add.graphics().setDepth(20);
    this.markRing = this.add.graphics().setDepth(11);
    this.bits = this.add.graphics().setDepth(19);
    const wash = this.add.rectangle(w / 2, h / 2, w * 3, h * 3, light.wash, light.washAlpha).setDepth(40);
    this.world.add([this.leaves, this.markRing, this.bits, wash]);
    for (let i = 0; i < 24; i++) this.leafList.push({ x: Math.random() * w, y: Math.random() * h * 0.8, z: 0.4 + Math.random(), spin: Math.random() * 6 });
  }

  private painted(key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): string {
    if (this.textures.exists(key)) this.textures.remove(key);
    const texture = this.textures.createCanvas(key, Math.max(1, w), Math.max(1, h))!;
    paint(texture.getContext(), w, h);
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    return key;
  }

  /* ---------------------------------------------------------------- */
  /* What is in front of his eyes                                      */
  /* ---------------------------------------------------------------- */

  private label(size: number, text = ""): Phaser.GameObjects.Text {
    const { dpr } = this.options;
    return this.add
      .text(0, 0, text, { fontFamily: "system-ui, sans-serif", fontSize: `${Math.round(size * dpr)}px`, fontStyle: "bold", color: "#fff4d6", stroke: "#2b1d33", strokeThickness: 3 * dpr, align: "center" })
      .setOrigin(0.5);
  }

  private button(x: number, y: number, r: number, text: string): Button {
    const label = this.label(r > 30 * this.options.dpr ? 13 : 10, text).setPosition(x, y).setDepth(71);
    this.view.add(label);
    return { x, y, r, label };
  }

  private lensRadius(): number {
    return Math.min(this.scale.height * 0.47, this.scale.width * 0.36);
  }

  private buildView(w: number, h: number): void {
    const { dpr } = this.options;
    const radius = this.lensRadius();

    const cells = 48;
    const shade = this.painted("hunt-shade", cells, cells, (ctx) => {
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const d = Math.hypot((x + 0.5) / cells - 0.5, (y + 0.5) / cells - 0.5) * 2;
          ctx.fillStyle = `rgba(22,12,32,${Math.max(0, Math.min(0.55, (d - 0.75) * 0.9)).toFixed(3)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    });
    this.textures.get(shade).setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.shade = this.add.image(0, 0, shade).setOrigin(0).setDisplaySize(w, h).setDepth(10);

    // Black all round a soft-edged hole. A little bigger than the screen, so the recoil never shows its edge.
    const over = Math.round(h * 0.16);
    const lens = this.painted("hunt-lens", w + over * 2, h + over * 2, (ctx, cw, ch) => {
      const [cx, cy] = [cw / 2, ch / 2];
      ctx.fillStyle = "rgb(8,5,12)";
      ctx.fillRect(0, 0, cw, ch);
      const hole = ctx.createRadialGradient(cx, cy, radius * 0.96, cx, cy, radius);
      hole.addColorStop(0, "rgba(0,0,0,1)");
      hole.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = hole;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
      const rim = ctx.createRadialGradient(cx, cy, radius * 0.66, cx, cy, radius);
      rim.addColorStop(0, "rgba(8,5,12,0)");
      rim.addColorStop(1, "rgba(8,5,12,0.55)");
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3 * dpr;
      ctx.strokeStyle = "rgba(190,205,225,0.18)";
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 5 * dpr, 0, Math.PI * 2);
      ctx.stroke();
    });
    this.textures.get(lens).setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.lens = this.add.image(w / 2, h / 2, lens).setDepth(20).setAlpha(0);

    this.reticle = this.add.graphics().setDepth(30).setAlpha(0);
    this.marks = this.bow ? HOLD_MARKS.bow.map((yards) => this.label(9, `${yards}`).setDepth(33)) : this.drawReticle(radius);
    this.pins = this.add.graphics().setDepth(32);
    this.readout = this.add.graphics().setDepth(40);
    this.yards = this.label(13, `${this.range} yd`).setDepth(41);
    this.said = this.label(15).setDepth(75).setAlpha(0).setWordWrapWidth(w * 0.6);

    // Held low and off to the right, so it never stands between the player and the animal.
    const key = this.bow ? BOW : RIFLE;
    const source = this.textures.get(key).getSourceImage();
    const size = Math.max(1, Math.floor(Math.min((h * 0.52) / source.height, (w * 0.36) / source.width) * 4) / 4);
    this.held = this.add.image(w - 44 * dpr, h, key).setOrigin(1, 1).setScale(size).setDepth(50).setTint(this.light.tint);
    this.hands = this.add.graphics().setDepth(70);
    this.rain = this.add.graphics().setDepth(5);
    this.view.add([this.shade, this.lens, this.reticle, this.readout, this.yards, this.said, this.held, this.pins, this.hands, this.rain]);
    this.view.add(this.marks);

    const margin = 44 * dpr;
    const foot = h - 24 * dpr;
    this.scopeButton = this.button(w - margin - 40 * dpr, foot - 40 * dpr, 40 * dpr, "SCOPE");
    this.fireButton = this.button(w - margin - 40 * dpr, foot - 40 * dpr, 42 * dpr, "FIRE");
    this.breathButton = this.button(margin + 40 * dpr, foot - 40 * dpr, 40 * dpr, "HOLD\nBREATH");
    this.callButton = this.button(margin + 22 * dpr, this.bow ? h * 0.4 : Math.min(h * 0.53, foot - 128 * dpr), 28 * dpr, "CALL");
    this.lowerButton = this.button(w - margin - 24 * dpr, h * 0.4, 24 * dpr, "LOWER");

    this.flash = this.add.rectangle(0, 0, w, h, 0xfff1c4, 0).setOrigin(0).setDepth(90);
    this.view.add(this.flash);
  }

  /** The crosshair, the marks to hold at 150 and 200 yards under it, and the ones to hold into the wind beside it. */
  private drawReticle(radius: number): Phaser.GameObjects.Text[] {
    const g = this.reticle;
    const { dpr, weapon } = this.options;
    const [cx, cy] = [this.scale.width / 2, this.scale.height / 2];
    /** Screen px per art px at one yard. */
    const k = this.scale2 * this.range;
    const line = (x0: number, y0: number, x1: number, y1: number, width: number) => {
      g.lineStyle(width + 2 * dpr, 0xfff4d6, 0.3).lineBetween(x0, y0, x1, y1);
      g.lineStyle(width, 0x14091a, 0.95).lineBetween(x0, y0, x1, y1);
    };
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]] as const) {
      const inner = radius * 0.42;
      line(cx + dx * 5 * dpr, cy + dy * 5 * dpr, cx + dx * inner, cy + dy * inner, 1.2 * dpr);
      line(cx + dx * inner, cy + dy * inner, cx + dx * radius, cy + dy * radius, dy === -1 ? 1.2 * dpr : 4 * dpr);
    }
    g.fillStyle(0xe5553f, 1).fillCircle(cx, cy, 1.6 * dpr);

    const labels: Phaser.GameObjects.Text[] = [];
    for (const yards of HOLD_MARKS.rifle) {
      const y = cy + (dropAt(weapon, yards) * k) / yards;
      line(cx - 7 * dpr, y, cx + 7 * dpr, y, 1.2 * dpr);
      labels.push(this.label(9, `${yards}`).setPosition(cx + 18 * dpr, y).setDepth(31));
    }
    for (const wind of [-1, -0.5, 0.5, 1]) {
      const x = cx + (driftAt(weapon, wind, 100) * k) / 100;
      const tall = (Math.abs(wind) === 1 ? 7 : 4) * dpr;
      line(x, cy - tall, x, cy + tall, 1.2 * dpr);
    }
    return labels;
  }

  /* ---------------------------------------------------------------- */
  /* Hands                                                             */
  /* ---------------------------------------------------------------- */

  private on(button: Button, x: number, y: number): boolean {
    return Math.hypot(x - button.x, y - button.y) <= button.r * 1.2;
  }

  /** A finger or a mouse button went down, at CSS px. */
  press(cssX: number, cssY: number, mouse: boolean, id = 0, button = 0): void {
    if (this.phase === "done" || !this.lowerButton) return;
    const { dpr } = this.options;
    const [x, y] = [cssX * dpr, cssY * dpr];
    if (mouse) this.mouseAt = { x: cssX, y: cssY };
    if (button === 0 && this.arrows.length === 0 && this.on(this.callButton, x, y)) {
      this.whistle();
      return;
    }
    if (this.bow) {
      if (this.drawId === null && this.canGoBack() && (this.on(this.lowerButton, x, y) || (mouse && button === 2))) this.goBack();
      else if (mouse && button === 2) this.slacken();
      else if (this.drawId === null) {
        this.pointers.set(id, { role: "aim", x: cssX, y: cssY });
        this.startDraw(id);
      }
      return;
    }
    if (!this.scoped) {
      if (this.canGoBack() && (this.on(this.lowerButton, x, y) || (mouse && button === 2))) {
        this.goBack();
        return;
      }
      // The button brings the scope up where it was last; anywhere else, on the spot touched.
      this.raise(this.on(this.scopeButton, x, y) ? null : { x, y });
      this.pointers.set(id, { role: "aim", x: cssX, y: cssY });
      return;
    }
    if (mouse && button === 2) {
      this.lower();
      return;
    }
    if (this.on(this.breathButton, x, y)) {
      this.pointers.set(id, { role: "breath", x: cssX, y: cssY });
      this.startBreath();
    } else if (this.on(this.lowerButton, x, y)) this.lower();
    else if (mouse || this.on(this.fireButton, x, y)) this.fire();
    else this.pointers.set(id, { role: "aim", x: cssX, y: cssY });
  }

  /** The Use key: up to the eye, then the trigger. With a bow, down draws and up looses. */
  hold(): void {
    if (this.bow) this.startDraw(KEY_DRAW);
    else if (this.scoped) this.fire();
    else this.raise(null);
  }

  move(cssX: number, cssY: number, mouse: boolean, id = 0): void {
    if (!this.lowerButton) return;
    const held = this.pointers.get(id);
    const from = held?.role === "aim" ? held : mouse && !held ? this.mouseAt : null;
    if (mouse) this.mouseAt = { x: cssX, y: cssY };
    if (held) this.pointers.set(id, { role: held.role, x: cssX, y: cssY });
    if (!from || (!this.scoped && !this.bow) || this.phase === "done") return;
    const gain = (DRAG * this.options.dpr) / this.scale2;
    this.setAim(this.aim.x + (cssX - from.x) * gain, this.aim.y - (cssY - from.y) * gain);
  }

  /** Steering from a stick or the arrow keys, each way -1 to 1. */
  setPush(push: { x: number; y: number } | null): void {
    this.push = push ?? { x: 0, y: 0 };
  }

  /** A finger or button came up. The Use key has no id, and lets go of nothing but a bowstring. */
  release(id?: number): void {
    if (id === undefined) {
      if (this.drawId === KEY_DRAW) this.loose();
      return;
    }
    if (id === this.drawId) {
      const at = this.pointers.get(id);
      // Let go over the button and the string comes down without loosing.
      if (at && this.on(this.lowerButton, at.x * this.options.dpr, at.y * this.options.dpr)) {
        // The drag to the button was not aiming.
        this.aim = { ...this.drawnFrom };
        this.slacken();
      } else this.loose();
    }
    if (this.pointers.get(id)?.role === "breath") this.endBreath();
    this.pointers.delete(id);
  }

  /** The finger was taken away by the phone. */
  letDown(id?: number): void {
    if (id !== undefined && id === this.drawId) this.slacken();
    this.release(id);
  }

  private raise(at: { x: number; y: number } | null): void {
    this.scoped = true;
    if (at) this.setAim((at.x - this.scale.width / 2) / this.unit, (this.groundY - at.y) / this.unit);
  }

  private canCall(): boolean {
    return this.phase === "live" && !this.leaving && this.arrows.length === 0 && this.callMs === undefined &&
      this.clock >= (this.options.holdMs ?? 0) && Math.round(this.clock) + CALL_REACTION_MS < AIM_WINDOW_MS;
  }

  private whistle(): void {
    if (!this.canCall()) return;
    this.callMs = Math.round(this.clock);
    this.callbacks.onCall?.();
  }

  /** A whistle gives away the position even if the weapon comes down. */
  private canGoBack(): boolean {
    return this.phase === "live" && !this.options.practice && this.arrows.length === 0 && this.callMs === undefined;
  }

  private goBack(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.callbacks.onBack?.();
  }

  private lower(): void {
    this.scoped = false;
    this.endBreath();
  }

  private startBreath(): void {
    if (!this.scoped || this.phase === "done" || this.breathSince !== null || this.clock < this.breathAfter) return;
    this.breathSince = Math.round(this.clock);
    this.callbacks.onDraw?.();
  }

  private endBreath(): void {
    if (this.breathSince === null) return;
    this.breathSince = null;
    this.breathAfter = this.clock + TAKE_BREATH_AGAIN_MS;
  }

  private setAim(x: number, y: number): void {
    const reach = Math.min(AIM_REACH, (this.scale.width * 0.46) / this.unit);
    this.aim.x = Math.max(-reach, Math.min(reach, x));
    this.aim.y = Math.max(-14, Math.min(AIM_REACH, (this.groundY * 0.75) / this.unit, y));
  }

  private canFire(): boolean {
    return this.phase === "live" && this.scoped && this.eye > 0.9 && this.clock >= Math.max(this.readyAt, this.options.holdMs ?? 0) && this.arrows.length < MAX_ARROWS;
  }

  private fire(): void {
    if (this.canFire()) this.shoot(this.breathSince ?? Math.round(this.clock));
  }

  private startDraw(id: number): void {
    // Accept a held finger as soon as the bow appears. The release gate
    // below still enforces both the draw and the interval between shots.
    if (this.phase !== "live" || this.drawId !== null || this.arrows.length >= MAX_ARROWS) return;
    this.drawId = id;
    this.drawnFrom = { ...this.aim };
    this.breathSince = Math.round(this.clock);
    this.callbacks.onDraw?.();
  }

  private slacken(): void {
    this.drawId = null;
    this.breathSince = null;
  }

  /** Short of a full draw there is no arrow to speak of, and it comes down. */
  private loose(): void {
    const since = this.breathSince;
    this.slacken();
    if (since === null || this.phase !== "live" || this.clock < this.fullDrawAt(since)) return;
    this.shoot(since);
  }

  private fullDrawAt(since: number): number {
    return Math.max(since + DRAW_MS, this.readyAt, this.options.holdMs ?? 0);
  }

  private shoot(pressMs: number): void {
    const releaseMs = Math.round(this.clock);
    const arrow: Arrow = {
      pressMs, releaseMs, x: round2(this.aim.x), y: round2(this.aim.y),
      ...(this.arrows.length === 0 && this.callMs !== undefined ? { callMs: this.callMs } : {}),
    };
    this.arrows.push(arrow);
    this.flying = resolveArrow(this.options, this.beats, arrow, this.startledMs, this.callMs);
    this.phase = "flight";
    this.readyAt = releaseMs + BOLT_MS;
    this.words = null;
    this.endBreath();
    this.callbacks.onLoose?.();
    // A bow has no flash, smoke or kick.
    if (!this.bow) this.recoil();
  }

  private recoil(): void {
    const { width: w, height: h } = this.scale;
    const { dpr, reducedMotion } = this.options;
    for (let i = 0; i < 9; i++) {
      this.smoke.push({ x: w / 2 + (Math.random() - 0.5) * 90 * dpr, y: h * 0.86, vx: (Math.random() - 0.3) * 0.05 * dpr, vy: -(0.03 + Math.random() * 0.07) * dpr, life: 700 + Math.random() * 500, age: 0, size: (7 + Math.random() * 11) * dpr, colour: 0xd9d3c7, spin: 0 });
    }
    if (reducedMotion) return;
    this.kick = { x: (Math.random() - 0.5) * 9, y: 24 };
    this.flash.setAlpha(0.5);
    this.tweens.add({ targets: this.flash, alpha: 0, duration: 150, ease: "Quad.easeOut" });
    this.cameras.main.shake(150, 0.006);
    this.eyes.shake(110, 0.004);
    // The spent case comes out as the bolt is worked.
    this.time.delayedCall(520, () => {
      this.brass.push({ x: w * 0.6, y: h * 0.8, vx: (0.35 + Math.random() * 0.15) * dpr, vy: -(0.55 + Math.random() * 0.15) * dpr, life: 1_100, age: 0, size: 5 * dpr, colour: 0xf2c14e, spin: 0 });
    });
  }

  /* ---------------------------------------------------------------- */
  /* Each frame                                                        */
  /* ---------------------------------------------------------------- */

  override update(_time: number, delta: number): void {
    const dt = Math.min(delta, 100);
    this.seconds += dt / 1_000;
    this.clock += dt;
    if (this.push.x !== 0 || this.push.y !== 0) {
      const speed = (dt * 0.22 * this.options.dpr) / this.scale2;
      this.setAim(this.aim.x + this.push.x * speed, this.aim.y - this.push.y * speed);
    }
    if (this.phase === "flight" && this.flying && this.clock >= this.flying.arriveMs) this.land(this.flying);
    if (this.phase === "live") {
      const over = this.startledMs === null ? this.clock > aimDeadline(this.options, this.callMs) + 600 : this.clock > this.startledMs + STARTLE_MS + SECOND_CHANCE_MS + 300;
      if (over) this.finish(this.arrows.length > 0 ? resolveArrows(this.options, this.arrows) : { zone: "miss", score: 0, miss: null, foul: null, part: null, spot: null });
    }
    if (this.phase === "done" && !this.leaving) {
      // After a clean one he lowers the rifle and looks at what he has done.
      if (this.hit && this.clock - this.doneAt > 1_300) this.lower();
      // A wounded one is watched running, not through the glass.
      if (this.bolting && this.clock - this.doneAt > 350) this.lower();
      const linger = this.options.practice ? 850 : this.hit ? HIT_MS : GONE_MS;
      if (this.clock - this.doneAt > linger) {
        this.leaving = true;
        this.callbacks.onDone?.();
        return;
      }
    }
    this.drawAll(dt);
  }

  private land(result: ArrowResult): void {
    this.flying = null;
    const hit = result.zone !== "miss";
    this.callbacks.onLanded?.(hit);
    if (hit) {
      // One hit badly does not go down. It gets away from him.
      if (result.zone === "bad") {
        const was = quarryAt(this.options, this.beats, result.arriveMs, this.startledMs, this.callMs);
        this.bolting = { x: was.x, away: was.x > 0 ? -1 : 1 };
      } else this.hit = true;
      this.finish(resolveArrows(this.options, this.arrows));
      return;
    }
    this.throwUp(result.x, Math.max(0, result.y));
    if (result.miss === "late") {
      this.finish(resolveArrows(this.options, this.arrows));
      return;
    }
    this.startledMs ??= result.arriveMs;
    if (result.miss) this.words = { miss: result.miss, until: this.clock + WORDS_MS };
    if (this.arrows.length < MAX_ARROWS) {
      this.phase = "live";
      this.callbacks.onCue?.("second", result.miss);
      return;
    }
    const was = quarryAt(this.options, this.beats, result.arriveMs, this.startledMs, this.callMs);
    this.bolting = { x: was.x, away: was.facing };
    this.finish(resolveArrows(this.options, this.arrows));
  }

  /** Dirt and leaves where a bullet that missed went in. */
  private throwUp(x: number, y: number): void {
    const colours = [0x8a6a44, 0x6b4f36, 0x7f9c56, 0xb8cf5c];
    for (let i = 0; i < 18; i++) {
      this.puffs.push({ x: this.toX(x), y: this.toY(y), vx: (Math.random() - 0.5) * 0.09 * this.unit, vy: -(0.02 + Math.random() * 0.1) * this.unit, life: 420 + Math.random() * 300, age: 0, size: this.unit * (1.6 + Math.random() * 2), colour: colours[i % colours.length], spin: 0 });
    }
  }

  /** Leaving gives up any unused shot. A released shot still counts, even in flight. */
  finishOnExit(): boolean {
    if (this.options.practice || this.arrows.length === 0) return false;
    if (this.phase !== "done") this.finish(resolveArrows(this.options, this.arrows));
    return true;
  }

  private finish(result: ShotResult): void {
    this.phase = "done";
    this.doneAt = this.clock;
    this.slacken();
    this.callbacks.onCue?.("over", null);
    this.callbacks.onResult?.(this.arrows, result);
  }

  /* ---------------------------------------------------------------- */
  /* Drawing                                                           */
  /* ---------------------------------------------------------------- */

  private kind(): string {
    return spriteOf(this.options);
  }

  /** The frame that shows what it is doing, and how far off the ground it is. */
  private pose(at: ReturnType<typeof quarryAt>): { frame: string; lift: number } {
    const still = this.options.reducedMotion;
    if (this.hit && this.phase === "done") return { frame: this.clock - this.doneAt < 420 ? "flee2" : "flee3", lift: 0 };
    const bounding = this.bolting !== null || at.act === "startle" || (at.act === "gone" && (this.startledMs !== null || this.callMs !== undefined));
    if (bounding) {
      const step = Math.floor(this.clock / 150) % 2;
      return { frame: `flee${step}`, lift: still ? 0 : Math.abs(Math.sin((this.clock / 300) * Math.PI)) * 9 };
    }
    // The same choice the rules make, so the drawing on screen is the one the bullet is tested against.
    return { frame: frameFor(at, Math.round(this.clock)), lift: 0 };
  }

  /** Where the crosshair is now, sway and all, in art px. */
  private crosshair(): { x: number; y: number } {
    const at = Math.round(this.clock);
    const sway = swayAt(this.options, at, this.breathSince === null ? 0 : at - this.breathSince);
    return { x: this.aim.x + sway.x, y: this.aim.y + sway.y };
  }

  private drawAll(dt: number): void {
    const { width: w, height: h } = this.scale;
    const still = this.options.reducedMotion;
    const wind = windFor(this.options.seed, Math.round(this.clock), this.options.approach?.bearing);
    this.eye = still ? (this.scoped ? 1 : 0) : Math.max(0, Math.min(1, this.eye + (this.scoped ? dt : -dt) / SCOPE_MS));
    const eye = smoothstep(this.eye);
    const settle = Math.exp(-dt / 110);
    this.kick = { x: this.kick.x * settle, y: this.kick.y * settle };

    // The animal.
    const stood = quarryAt(this.options, this.beats, Math.round(this.hit && this.phase === "done" ? this.doneAt : this.clock), this.startledMs, this.callMs);
    const since = this.clock - this.doneAt;
    const at = this.bolting ? { ...stood, facing: this.bolting.away, x: this.bolting.x + this.bolting.away * since * 0.17 } : stood;
    const { frame, lift } = this.pose(at);
    this.animal.setFrame(`${this.kind()}/${frame}`).setFlipX(at.facing < 0).setPosition(this.toX(at.x), this.toY(lift - 1));
    this.shadow.setPosition(this.toX(at.x), this.groundY).setScale(lift > 0 ? 0.75 : 1).setSize(SPRITES[spriteOf(this.options)].w * 0.34 * this.unit, 8 * this.unit);
    this.animal.setAlpha(at.act === "gone" && Math.abs(at.x) > 190 ? Math.max(0, 1 - (Math.abs(at.x) - 190) / 60) : 1);
    this.shadow.setAlpha(0.3 * this.animal.alpha);

    // The lung outline stays on the animal. In practice a gold bead shows
    // where the shot would land, leaving the player to lead movement.
    const visibleTarget = this.phase === "live" && at.act !== "gone" && at.act !== "startle";
    this.markRing.clear();
    if ((this.options.practice || this.options.assist) && (this.scoped || this.bow) && visibleTarget) {
      const mark = markFor(this.options);
      const px = this.options.dpr / (this.bow ? 1 : ZOOM);
      this.markRing.lineStyle(1.4 * px, 0xfff4d6, 0.8);
      this.markRing.strokeEllipse(this.toX(at.x + mark.x * at.facing), this.toY(mark.y), mark.rx * 2 * this.unit, mark.ry * 2 * this.unit, 32);
    }

    // The grass and the near trees lean the way the bullet will be carried.
    for (const { image, phase, reach } of this.swayers) {
      image.setAngle(still ? wind * 2 : (wind * 2.4 + Math.sin(this.seconds * 1.6 + phase) * 1.1) * reach);
    }

    // The two views of the clearing, and the step between them.
    const cross = this.crosshair();
    const camera = this.cameras.main;
    camera.setZoom(1 + (ZOOM - 1) * eye);
    camera.centerOn(
      w / 2 + (this.toX(cross.x + this.kick.x) - w / 2) * eye,
      h / 2 + (this.toY(cross.y + this.kick.y) - h / 2) * eye,
    );

    this.drawLeaves(wind, dt);
    this.drawBits(dt);
    this.drawRain(wind);

    const drop = this.kick.y * this.scale2 * 0.35;
    this.lens.setAlpha(eye).setPosition(w / 2 + this.kick.x * this.scale2 * 0.3, h / 2 + drop);
    this.reticle.setAlpha(eye).setPosition(0, drop * 0.6);
    if (!this.bow) for (const mark of this.marks) mark.setAlpha(eye);
    this.shade.setAlpha(1 - eye);
    const breathe = still ? 0 : Math.sin(this.seconds * 1.7) * 3 * this.options.dpr;
    if (this.bow) this.drawBow(cross, breathe, dt);
    else this.held.setAlpha(1 - eye).setPosition(w - 44 * this.options.dpr - eye * w * 0.16, h * 1.09 + breathe - eye * h * 0.19);

    // Draw over the pins and reticle so even a small correction is visible.
    if (this.options.practice && visibleTarget && (this.bow || eye === 1)) {
      const origin = this.bow ? { x: this.toX(cross.x), y: this.toY(cross.y) } : { x: w / 2, y: h / 2 };
      const { x, y } = practiceImpact(origin, this.options.weapon, this.range, wind, this.scale2);
      const px = this.options.dpr;
      this.hands.lineStyle(3.6 * px, 0x14091a, 0.85).strokeCircle(x, y, 4.5 * px);
      this.hands.lineStyle(1.8 * px, 0xffd23f, 1).strokeCircle(x, y, 4.5 * px);
    }

    this.drawReadout(wind, eye);
    this.drawButtons();

    const words = this.words && this.clock < this.words.until ? this.words : null;
    this.said.setAlpha(words ? Math.min(1, (words.until - this.clock) / 400) : 0);
    if (words) this.said.setText(MISS_WORDS[words.miss]).setPosition(w / 2, h * 0.87);
  }

  /** The bow coming up, its pins where the crosshair would be, how the arm is holding, and the arrow on its way. */
  private drawBow(cross: { x: number; y: number }, breathe: number, dt: number): void {
    const { width: w, height: h } = this.scale;
    const { dpr, level, reducedMotion } = this.options;
    const drawn = this.drawId !== null;
    this.pull = reducedMotion ? (drawn ? 1 : 0) : Math.max(0, Math.min(1, this.pull + (drawn ? dt / DRAW_MS : -dt / 140)));
    const up = smoothstep(this.pull);
    // Keep the upper limb below the vital area, including on small game to the right.
    this.held.setPosition(w - 8 * dpr - up * w * 0.04, h * 1.22 + breathe - up * h * 0.08);

    const g = this.pins;
    g.clear();
    const playing = this.phase !== "done";
    for (const mark of this.marks) mark.setVisible(playing);

    if (this.flying) {
      const arrow = this.arrows[this.arrows.length - 1];
      const t = Math.max(0, Math.min(1, (this.clock - arrow.releaseMs) / Math.max(1, this.flying.arriveMs - arrow.releaseMs)));
      const from = { x: w * 0.66, y: h * 0.82 };
      const to = { x: this.toX(this.flying.x), y: this.toY(this.flying.y) };
      const at = (s: number) => ({ x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s - Math.sin(s * Math.PI) * h * 0.04 });
      const [tail, head] = [at(Math.max(0, t - 0.12)), at(t)];
      g.lineStyle(5 * dpr, 0x2b1d33, 0.9).lineBetween(tail.x, tail.y, head.x, head.y);
      g.lineStyle(2.4 * dpr, 0xe9c79a, 1).lineBetween(tail.x, tail.y, head.x, head.y);
      g.fillStyle(0xc9584a, 1).fillCircle(tail.x, tail.y, 3 * dpr);
    }
    if (!playing) return;

    const [x, y] = [this.toX(cross.x), this.toY(cross.y)];
    const faint = drawn ? 1 : 0.55;
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      g.lineStyle(3.6 * dpr, 0x14091a, 0.8 * faint).lineBetween(x0, y0, x1, y1);
      g.lineStyle(1.6 * dpr, 0xfff4d6, faint).lineBetween(x0, y0, x1, y1);
    };
    g.fillStyle(0x14091a, 0.8 * faint).fillCircle(x, y, 4 * dpr);
    g.fillStyle(0xe5553f, faint).fillCircle(x, y, 2.4 * dpr);
    for (const [i, yards] of HOLD_MARKS.bow.entries()) {
      const pin = y + dropAt("bow", yards) * this.unit;
      line(x - 7 * dpr, pin, x + 7 * dpr, pin);
      this.marks[i].setPosition(x + 18 * dpr, pin).setAlpha(faint);
    }
    // The wind's marks, for an arrow at the first pin's range.
    const near = y + dropAt("bow", HOLD_MARKS.bow[0]) * this.unit;
    for (const share of [-1, -0.5, 0.5, 1]) {
      const side = x + driftAt("bow", share, HOLD_MARKS.bow[0]) * this.unit;
      if (Math.abs(side - x) > 10 * dpr) line(side, near - 3 * dpr, side, near + 3 * dpr);
    }

    if (this.breathSince === null) return;
    // Filling while he draws, then running down as the arm tires.
    const held = this.clock - this.breathSince;
    const ready = this.fullDrawAt(this.breathSince);
    const left = this.clock < ready ? held / (ready - this.breathSince) : breathAt(held, level);
    const colour = this.clock < ready ? 0xfff4d6 : left > 0.3 ? 0x9fd86a : left > 0 ? 0xf0a044 : 0xe5553f;
    g.lineStyle(3 * dpr, colour, 0.95);
    g.beginPath();
    g.arc(x, y, 16 * dpr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, left), false, 0.02);
    g.strokePath();
  }

  private drawLeaves(wind: number, dt: number): void {
    const g = this.leaves;
    g.clear();
    const { width: w, height: h } = this.scale;
    const { dpr, reducedMotion } = this.options;
    if (reducedMotion) return;
    for (const [i, leaf] of this.leafList.entries()) {
      leaf.spin += dt * 0.004;
      leaf.x += wind * leaf.z * dt * 0.09 * dpr;
      leaf.y += leaf.z * dt * 0.014 * dpr;
      if (leaf.x < -20) leaf.x += w + 40;
      if (leaf.x > w + 20) leaf.x -= w + 40;
      if (leaf.y > h * 0.8) leaf.y -= h * 0.75;
      const s = dpr * (0.7 + leaf.z * 0.6);
      g.fillStyle(i % 2 === 0 ? 0xe9a24d : 0xb8cf5c, 0.9);
      g.fillRect(leaf.x, leaf.y + Math.sin(leaf.spin) * 8 * dpr, s * 2, Math.max(1, s * (0.4 + Math.abs(Math.sin(leaf.spin * 2)))));
    }
  }

  /** Thrown dirt in the clearing; smoke and the spent case in front of him. */
  private drawBits(dt: number): void {
    const step = (list: Bit[], fall: number, draw: (bit: Bit, left: number) => void) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const bit = list[i];
        bit.age += dt;
        if (bit.age > bit.life) {
          list.splice(i, 1);
          continue;
        }
        bit.vy += fall * dt;
        bit.x += bit.vx * dt;
        bit.y += bit.vy * dt;
        bit.spin += dt * 0.02;
        draw(bit, 1 - bit.age / bit.life);
      }
    };
    this.bits.clear();
    step(this.puffs, 0.00028 * this.unit, (bit, left) => {
      this.bits.fillStyle(bit.colour, Math.min(1, left * 2)).fillRect(bit.x, bit.y, bit.size, bit.size);
    });
    const g = this.hands;
    g.clear();
    step(this.smoke, -0.000_02 * this.options.dpr, (bit, left) => {
      const block = Math.max(2, Math.round(3 * this.options.dpr));
      const snap = (v: number) => Math.round(v / block) * block;
      const reach = bit.size * (1.6 - left);
      g.fillStyle(bit.colour, left * 0.35);
      for (let i = 0; i < 9; i++) {
        const [a, r] = [i * 2.4, reach * Math.sqrt((i + 0.5) / 9)];
        g.fillRect(snap(bit.x + Math.cos(a) * r), snap(bit.y + Math.sin(a) * r), block * 2, block * 2);
      }
    });
    step(this.brass, 0.0022 * this.options.dpr, (bit) => {
      const [cos, sin] = [Math.cos(bit.spin), Math.sin(bit.spin)];
      const long = bit.size * 1.6;
      g.lineStyle(bit.size, 0x2b1d33, 1).lineBetween(bit.x - cos * long, bit.y - sin * long, bit.x + cos * long, bit.y + sin * long);
      g.lineStyle(bit.size * 0.62, bit.colour, 1).lineBetween(bit.x - cos * long * 0.85, bit.y - sin * long * 0.85, bit.x + cos * long * 0.85, bit.y + sin * long * 0.85);
    });
  }

  private drawRain(wind: number): void {
    const g = this.rain;
    g.clear();
    if (!this.options.raining) return;
    const { width: w, height: h } = this.scale;
    const { dpr } = this.options;
    g.lineStyle(dpr, 0xcfe3f2, 0.35);
    const fallen = this.options.reducedMotion ? 0 : this.seconds * 900 * dpr;
    for (let i = 0; i < 70; i++) {
      const x = (((rand(i + 900) * w + wind * fallen * 0.35) % w) + w) % w;
      const y = (rand(i + 960) * h + fallen) % h;
      g.lineBetween(x, y, x + wind * 9 * dpr, y + 14 * dpr);
    }
  }

  /** The range he reads off and the wind, one to three chevrons pointing where it blows. */
  private drawReadout(wind: number, eye: number): void {
    const g = this.readout;
    g.clear();
    const { width: w, height: h } = this.scale;
    const { dpr } = this.options;
    // Out to the side of the glass once it is up, clear of the crosshair.
    const side = Math.max(52 * dpr, (w / 2 - this.lensRadius()) / 2);
    const at = eye > 0.5 ? { x: side - 34 * dpr, y: h * 0.34 } : { x: w / 2 - 34 * dpr, y: 26 * dpr };
    const top = at.y;
    this.yards.setPosition(at.x, top);
    if (wind === 0) {
      const x = at.x + 62 * dpr;
      g.lineStyle(6 * dpr, 0x2b1d33, 0.7).lineBetween(x - 6 * dpr, top, x + 6 * dpr, top);
      g.lineStyle(2.6 * dpr, 0xfff4d6, 1).lineBetween(x - 6 * dpr, top, x + 6 * dpr, top);
      return;
    }
    const count = Math.abs(wind) > 0.74 ? 3 : Math.abs(wind) > 0.42 ? 2 : 1;
    const way = wind > 0 ? 1 : -1;
    for (let i = 0; i < count; i++) {
      const x = at.x + 62 * dpr + way * (i - (count - 1) / 2) * 11 * dpr;
      const chevron = [{ x: x - way * 4 * dpr, y: top - 6 * dpr }, { x: x + way * 4 * dpr, y: top }, { x: x - way * 4 * dpr, y: top + 6 * dpr }] as Phaser.Math.Vector2[];
      g.lineStyle(6 * dpr, 0x2b1d33, 0.7).strokePoints(chevron);
      g.lineStyle(2.6 * dpr, 0xfff4d6, 1).strokePoints(chevron);
    }
  }

  private drawButtons(): void {
    const g = this.hands;
    const { dpr, level } = this.options;
    const playing = this.phase !== "done";
    const show = (button: Button, on: boolean, ready: boolean, fill: number) => {
      button.label.setVisible(on).setAlpha(ready ? 1 : 0.45);
      if (!on) return;
      g.fillStyle(fill, ready ? 0.82 : 0.45).fillCircle(button.x, button.y, button.r);
      g.lineStyle(2.5 * dpr, 0xfff4d6, ready ? 0.9 : 0.35).strokeCircle(button.x, button.y, button.r);
    };
    // The ring counts down to departure. Calling twice must never release a shot.
    const calling = playing && this.arrows.length === 0;
    const call = this.callButton;
    show(call, calling, this.callMs !== undefined || this.canCall(), this.callMs === undefined ? 0x2b1d33 : 0x643c24);
    if (calling && this.callMs !== undefined) {
      const end = aimDeadline(this.options, this.callMs);
      const left = Math.max(0, (end - this.clock) / (end - this.callMs));
      call.label.setText("ALERT");
      g.lineStyle(3 * dpr, left > 0.3 ? 0xffcd65 : 0xff7957, 1);
      g.beginPath();
      g.arc(call.x, call.y, call.r + 4 * dpr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left, false, 0.02);
      g.strokePath();
    }
    if (this.bow) {
      for (const button of [this.scopeButton, this.fireButton, this.breathButton]) show(button, false, false, 0);
      show(this.lowerButton, playing && (this.drawId !== null || this.canGoBack()), true, 0x2b1d33);
      // Arrows left, bottom left.
      for (let i = 0; i < MAX_ARROWS && playing; i++) {
        const [x, foot] = [this.breathButton.x - 16 * dpr + i * 18 * dpr, this.scale.height - 24 * dpr];
        const alpha = i < MAX_ARROWS - this.arrows.length ? 1 : 0.2;
        g.lineStyle(5 * dpr, 0x2b1d33, 0.9 * alpha).lineBetween(x, foot, x, foot - 42 * dpr);
        g.lineStyle(2.4 * dpr, 0xe9c79a, alpha).lineBetween(x, foot, x, foot - 42 * dpr);
        g.fillStyle(0xbfc6cc, alpha).fillTriangle(x - 5 * dpr, foot - 40 * dpr, x + 5 * dpr, foot - 40 * dpr, x, foot - 50 * dpr);
        g.fillStyle(0xc9584a, alpha).fillTriangle(x - 6 * dpr, foot, x + 6 * dpr, foot, x, foot - 14 * dpr);
      }
      return;
    }
    show(this.scopeButton, playing && !this.scoped, true, 0x2b1d33);
    show(this.fireButton, playing && this.scoped, this.canFire(), 0x9e2f36);
    show(this.breathButton, playing && this.scoped, this.breathSince !== null || this.clock >= this.breathAfter, 0x2b1d33);
    show(this.lowerButton, playing && (this.scoped || this.canGoBack()), true, 0x2b1d33);
    if (!playing || !this.scoped) return;

    // The breath left, run round the button.
    const left = this.breathSince === null ? 1 : breathAt(this.clock - this.breathSince, level);
    const ring = this.breathButton;
    g.lineStyle(4 * dpr, left > 0.3 ? 0x9fd86a : left > 0 ? 0xf0a044 : 0xe5553f, this.breathSince === null ? 0.35 : 1);
    g.beginPath();
    g.arc(ring.x, ring.y, ring.r + 5 * dpr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, left), false, 0.02);
    g.strokePath();
    // Rounds left.
    const { x, y, r } = this.fireButton;
    for (let i = 0; i < MAX_ARROWS; i++) {
      const cx = x - (MAX_ARROWS - 1) * 7 * dpr + i * 14 * dpr;
      const spent = i >= MAX_ARROWS - this.arrows.length;
      g.fillStyle(0x2b1d33, 0.9).fillRect(cx - 4 * dpr, y - r - 24 * dpr, 8 * dpr, 17 * dpr);
      if (spent) continue;
      g.fillStyle(0xf2c14e, 1).fillRect(cx - 2.5 * dpr, y - r - 18 * dpr, 5 * dpr, 10 * dpr);
      g.fillStyle(0xc9793f, 1).fillTriangle(cx - 2.5 * dpr, y - r - 18 * dpr, cx + 2.5 * dpr, y - r - 18 * dpr, cx, y - r - 23 * dpr);
    }
  }
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** A tint drawn part of the way toward a colour, to set things further off. */
function mixTint(tint: number, toward: string, share: number): number {
  const to = parseInt(toward.slice(1), 16);
  return [16, 8, 0].reduce((out, at) => {
    const from = (tint >> at) & 0xff;
    // A tint multiplies, so the far colour is lifted before it is mixed in.
    const lifted = Math.min(255, ((to >> at) & 0xff) * 1.6);
    return out | (Math.round(from + (lifted - from) * share) << at);
  }, 0);
}

/** A fixed scatter, so the clearing is the same one while it is looked at. */
function rand(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43_758.5453;
  return v - Math.floor(v);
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
function ridge(ctx: CanvasRenderingContext2D, w: number, h: number, colour: string, up: number, tall: number, every: number, seed: number): void {
  ctx.fillStyle = colour;
  const base = Math.floor(h * (1 - up * 0.55));
  ctx.fillRect(0, base, w, h - base);
  for (let x = -every, i = 0; x < w + every; x += every, i++) {
    const height = tall * (0.62 + rand(i + seed) * 0.5);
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
