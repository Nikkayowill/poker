import { MAX_FRAME_MS } from "@/lib/stackacres/world";
import { escapeFeedback, type FishingMiss, type FightInterruption } from "@/lib/stackacres/fishing-feedback";
import { LEGENDS } from "@/lib/stackacres/fishing-trips";
/**
 * The fight: the Phaser side of lib/stackacres/fishing-gauge.ts.
 *
 * That pure module holds every rule (how the fish swims, how the net falls, what a
 * miss costs). This file only draws it: the water rises over the farm, and the whole
 * screen is the lake or harbour with a depth band for the rod or a net to lift.
 * A brass tube fills as the player lands the fish.
 *
 * A SECOND SCENE rather than more methods on TopdownScene (../stackacres-td/scene.ts):
 * it wants its own camera and its own clock, and the farm must not redraw per frame of
 * a fight. While the water covers the farm, `onCovered` lets the map stop drawing it.
 *
 * PIXELS. Everything is laid out in art pixels and the camera zooms by a whole number of
 * device pixels, so the fish, the painted water (./fishing-water.ts) and the interface
 * share one grid. Words are the exception: they are drawn at the screen's own size and
 * scaled back down, so they stay sharp.
 *
 * INPUT. The farm game is built with Phaser's input off (the world listens on the host
 * element itself). This scene binds the same element in the CAPTURE phase and stops
 * each press there, which keeps a press meant for the net from also walking the farmer.
 *
 * FIXED COST: every object is made in `create` and reused. A resize rebuilds the lot.
 */

import * as Phaser from "phaser4";
import {
  BOLT_TELL_MS,
  FISH_MARKER_SPAN,
  PERFECT_FIGHT,
  createFishingGaugeState,
  gaugeAccuracy,
  gaugeOverlap,
  gaugeTension,
  netReady,
  pullNet,
  stepFishingGauge,
  type FishingGaugeState,
} from "@/lib/stackacres/fishing-gauge";
import { FISH, FISH_RARITIES, rarityStars, type FishSpecies, type FishingWater } from "@/lib/stackacres/fishing";
import type { FishingGear } from "@/lib/stackacres/toolbelt";
import fishArt from "@/lib/stackacres-td/fish-art.json";
import { castSwishSound, floatPlopSound, perfectCastSound, reelSpeed, reelStop, underwaterStart, underwaterStop, waterSound } from "@/lib/audio/stackacres-sfx";
import { paintDepths, paintShaft, paintSky, paintVignette, waterLight, waterPalette, type WaterLight, type WaterPalette } from "./fishing-water";

const FISHING_GAUGE_SCENE_KEY = "stackacres-fishing";

const ART = "/stackacres-td/fishing";
const FALLBACK_FONT_STACK = 'ui-monospace, "SF Mono", Menlo, monospace';

/** The water coming up over the farm, and going back down. */
const RISE_MS = 460;
const FALL_MS = 380;
/** How long the outcome stays up before the water goes back down. */
const LANDED_HOLD_MS = 900;
const ESCAPED_HOLD_MS = 700;

const SWIM_FRAMES = 6;
/** How far the water is painted past each edge, for the view to be knocked about in. */
const BLEED = 2;
const INK = "#1b1420";
const PAPER = 0xf1dcb0;
const PAPER_LIGHT = 0xfff0cc;
const PAPER_EDGE = 0xb9854e;
const WOOD_INK = 0x3a2230;

interface FishingGaugeSceneOptions {
  readonly legend?: boolean;
  readonly precision?: boolean;
  readonly heirloom?: boolean;
  readonly gear: FishingGear;
  /** The fish on the line: what is drawn, how it swims and how hard it is to land. */
  readonly species: FishSpecies;
  readonly water: FishingWater;
  /** The farm clock's hour, for the light. */
  readonly hour: number;
  /** Whether the farmer has landed one before. If not, the plate says "???". */
  readonly known: boolean;
  /** The farmer's first fish waits for the first press, so there is time to read how it works. */
  readonly firstFish?: boolean;
  /** Rain on the farm is rain on the water. */
  readonly raining?: boolean;
  /** The element the world scene reads its pointers off. This scene reads the same one. */
  readonly host: HTMLElement;
  /** Device pixel ratio the canvas was sized at. */
  readonly dpr: number;
  readonly reducedMotion?: boolean;
  /** The farmer's Fishing level (lib/stackacres/skills.ts). Lengthens the net a little. */
  readonly fishingLevel?: number;
  readonly fontFamily?: string;
  readonly random?: () => number;
}

export interface FishingGaugeSceneCallbacks {
  /** The fish is in the net. The shell's cue to POST `catch-fish`. */
  onLanded?: (species: FishSpecies, accuracy: number) => void;
  onEscaped?: (species: FishSpecies, miss: FishingMiss) => void;
  /** True once the water hides the farm, false when it starts to go back down. */
  onCovered?: (covered: boolean) => void;
  /** Fired once after either outcome, when the scene has stopped. */
  onClosed?: () => void;
}

interface Scenery {
  readonly image: Phaser.GameObjects.Image;
  readonly x: number;
  /** How much of the camera's drift it takes: 1 is on the same plane as the fish. */
  readonly near: number;
  /** Atlas name up to its frame number, when it sways. */
  readonly sway?: string;
  readonly phase: number;
}

interface Bubble {
  readonly image: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  wobble: number;
  live: boolean;
}

interface Minnow {
  readonly image: Phaser.GameObjects.Image;
  readonly dx: number;
  readonly dy: number;
  readonly phase: number;
}

function queueFishingArt(scene: Phaser.Scene): boolean {
  let queued = false;
  for (const [key, file] of [["sa-fish", "fish"], ["sa-water", "water"]] as const) {
    if (scene.textures.exists(key)) continue;
    scene.load.atlas(key, `${ART}/${file}.png`, `${ART}/${file}.json`);
    queued = true;
  }
  return queued;
}

/** Fetches the fight's pictures while the float is still settling, so the water comes up the moment something bites. */
export function warmFishingArt(scene: Phaser.Scene): void {
  if (queueFishingArt(scene)) scene.load.start();
}

export class FishingGaugeScene extends Phaser.Scene {
  private readonly options: FishingGaugeSceneOptions;
  private callbacks: FishingGaugeSceneCallbacks;
  private readonly random: () => number;

  private state: FishingGaugeState;
  private holding = false;
  private waiting = false;
  /** Set the moment the fight resolves: `update` stops stepping it, while the outcome plays. */
  private outcome: "landed" | "escaped" | null = null;
  private closing = false;
  /** Feedback only. A stall or lost gesture makes a timing diagnosis unreliable. */
  private interruption?: FightInterruption;
  /** The water is up and the fight is on. */
  private started = false;

  private readonly light: WaterLight;
  private readonly palette: WaterPalette;
  /** Device pixels per art pixel. */
  private zoomBy = 1;
  private w = 0;
  private h = 0;
  private surface = 0;
  /** Where the bottom and top of the gauge's 0..1 track sit. */
  private floorY = 0;
  private ceilY = 0;
  private centreX = 0;
  private netW = 0;
  private safe = { left: 0, right: 0, top: 0, bottom: 0 };

  private stage: Phaser.GameObjects.GameObject[] = [];
  private scenery: Scenery[] = [];
  private shafts: { image: Phaser.GameObjects.Image; phase: number; alpha: number }[] = [];
  private ridgeFar!: Phaser.GameObjects.TileSprite;
  private ridgeNear!: Phaser.GameObjects.TileSprite;
  private bed!: Phaser.GameObjects.TileSprite;
  private caustics: Phaser.GameObjects.TileSprite[] = [];
  private motes: { image: Phaser.GameObjects.Image; x: number; y: number; near: number; phase: number }[] = [];
  private minnows: Minnow[] = [];
  private school = { x: 0, y: 0, vx: 9, scare: 0 };
  private bubbles: Bubble[] = [];
  private nextBubble = 0;

  private sky!: Phaser.GameObjects.Image;
  private waves!: Phaser.GameObjects.Graphics;
  private line!: Phaser.GameObjects.Graphics;
  private fish!: Phaser.GameObjects.Image;
  private ghosts: Phaser.GameObjects.Image[] = [];
  private hook!: Phaser.GameObjects.Image;
  private fishX = 0;
  private fishDx = 0;
  private facing: 1 | -1 = 1;
  private turn = 1;
  private swim = 0;
  private missMs = 0;
  private drift = 0;
  private driftV = 0;

  private rodZone!: Phaser.GameObjects.Graphics;
  private netMesh!: Phaser.GameObjects.TileSprite;
  private netGlow!: Phaser.GameObjects.Rectangle;
  private netFloats!: Phaser.GameObjects.TileSprite;
  private netLeads!: Phaser.GameObjects.TileSprite;
  private netPoles: Phaser.GameObjects.Image[] = [];
  private glow = 0;

  private hud!: Phaser.GameObjects.Container;
  private tubeFill!: Phaser.GameObjects.Rectangle;
  private tubeShade!: Phaser.GameObjects.Rectangle;
  private tubeLid!: Phaser.GameObjects.Rectangle;
  private tubeShine!: Phaser.GameObjects.Rectangle;
  private tubeCap!: Phaser.GameObjects.Image;
  private tubeX = 0;
  private tubeTop = 0;
  private tubeH = 0;
  private guide!: Phaser.GameObjects.Container;
  private cue!: Phaser.GameObjects.Text;
  private counter!: Phaser.GameObjects.Text;
  private cueWidth = 0;
  private alertMark!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private sparks: Phaser.GameObjects.Image[] = [];
  private nextSpark = 0;

  private unbind: (() => void) | null = null;

  constructor(options: FishingGaugeSceneOptions, callbacks: FishingGaugeSceneCallbacks = {}) {
    super({ key: FISHING_GAUGE_SCENE_KEY });
    this.options = options;
    this.callbacks = callbacks;
    this.random = options.random ?? Math.random;
    this.light = waterLight(options.hour);
    this.palette = waterPalette(options.water, this.light);
    this.state = createFishingGaugeState(options.species, this.random, options.fishingLevel ?? 0, options.gear, options);
    this.waiting = options.firstFish === true;
  }

  /** Lets the shell swap handlers without rebuilding the scene. */
  setCallbacks(callbacks: FishingGaugeSceneCallbacks): void {
    this.callbacks = callbacks;
  }

  preload(): void {
    queueFishingArt(this);
  }

  create(): void {
    this.bindInput();
    this.build();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    waterSound();
    underwaterStart();

    const begin = (): void => {
      if (this.closing) return;
      this.started = true;
      this.callbacks.onCovered?.(true);
    };
    const camera = this.cameras.main;
    if (this.options.reducedMotion) {
      camera.fadeIn(200, 8, 24, 48);
      this.time.delayedCall(200, begin);
      if (this.interruption === "left") this.giveUp();
      return;
    }
    this.sky.setAlpha(0);
    this.hud.setAlpha(0);
    camera.scrollY = -this.h;
    this.tweens.add({ targets: camera, scrollY: 0, duration: RISE_MS, ease: "Cubic.easeOut", onComplete: begin });
    this.tweens.add({ targets: this.sky, alpha: 1, delay: RISE_MS * 0.55, duration: RISE_MS * 0.4 });
    this.tweens.add({ targets: this.hud, alpha: 1, delay: RISE_MS * 0.8, duration: 220 });
    if (this.interruption === "left") this.giveUp();
  }

  // ------------------------------------------------------------------ building

  private rebuild(): void {
    const { gameSize } = this.scale;
    if (this.closing || (gameSize.width === Math.round(this.w * this.zoomBy) && gameSize.height === Math.round(this.h * this.zoomBy))) return;
    this.tweens.killAll();
    this.build();
    this.cameras.main.scrollY = 0;
    if (!this.started) {
      this.started = true;
      this.callbacks.onCovered?.(true);
    }
    if (this.outcome) this.close();
  }

  private build(): void {
    for (const each of this.stage) each.destroy();
    this.stage = [];
    this.scenery = [];
    this.shafts = [];
    this.caustics = [];
    this.motes = [];
    this.minnows = [];
    this.bubbles = [];
    this.ghosts = [];
    this.netPoles = [];
    this.sparks = [];

    const { width, height } = this.scale.gameSize;
    this.zoomBy = Math.max(1, Math.round(Math.min(height / 232, width / 192)));
    this.w = width / this.zoomBy;
    this.h = height / this.zoomBy;
    this.cameras.main.setOrigin(0, 0).setZoom(this.zoomBy).setRoundPixels(true);
    this.safe = this.safeArea();

    const { h } = this;
    this.surface = Math.round(Math.max(26, h * 0.12) + this.safe.top);
    this.ceilY = this.surface + 12;
    this.floorY = Math.round(h - this.safe.bottom - Math.max(34, 54 * this.options.dpr / this.zoomBy));
    // Upright, the tube stands to the left of the net, so the net sits a little right of the middle.
    this.centreX = Math.round(this.w * (this.w < 260 ? 0.56 : 0.5));
    const art = fishArt[this.options.species];
    this.netW = Math.round(Math.min(this.w - (this.w < 260 ? 74 : 120), Math.max(116, art.w + 46)));
    this.fishX = this.centreX;

    this.buildWater();
    this.buildScenery();
    this.buildLife();
    if (this.state.net) this.buildNet();
    this.buildHud();
  }

  private keep<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.stage.push(object);
    return object;
  }

  /** A canvas texture painted once per fight. */
  private painted(key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): string {
    const name = `sa-fight-${key}`;
    if (this.textures.exists(name)) this.textures.remove(name);
    const wide = Math.ceil(w);
    const high = Math.ceil(h);
    const texture = this.textures.createCanvas(name, wide, high);
    if (texture) {
      paint(texture.getContext(), wide, high);
      texture.refresh();
    }
    return name;
  }

  private buildWater(): void {
    const { w, h, palette, surface } = this;
    const { water } = this.options;
    const wide = w + BLEED * 2;
    const depths = this.painted("depths", wide, h - surface + BLEED, (ctx, cw, ch) => paintDepths(ctx, cw, ch, palette));
    this.keep(this.add.image(-BLEED, surface, depths).setOrigin(0, 0).setDepth(0));
    const sky = this.painted("sky", wide, surface + 1 + BLEED, (ctx, cw, ch) => paintSky(ctx, cw, ch, palette, water, this.light));
    this.sky = this.keep(this.add.image(-BLEED, -BLEED, sky).setOrigin(0, 0).setDepth(0));

    const shaft = this.painted("shaft", 92, h * 0.86, paintShaft);
    const spread = [0.98, 0.76, 0.5, 0.26, 1.22];
    spread.forEach((at, i) => {
      const image = this.keep(
        this.add
          .image(w * at, surface, shaft)
          .setOrigin(1, 0)
          .setScale(i % 2 === 0 ? 1 : 0.7, 1)
          .setTint(palette.shaft)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(i < 3 ? 1 : 3.4),
      );
      this.shafts.push({ image, phase: i * 1.9, alpha: palette.shaftAlpha * (i % 2 === 0 ? 1 : 0.7) });
    });

    const ridge = (frame: string, tint: number, foot: number, depth: number, high: number) =>
      this.keep(this.add.tileSprite(-BLEED, h - foot, wide, high, "sa-water", frame).setOrigin(0, 1).setTint(tint).setDepth(depth));
    this.ridgeFar = ridge("ridge_far", palette.ridgeFar, 34, 2, 72);
    this.ridgeNear = ridge("ridge_near", palette.ridgeNear, 20, 3, 60);
    this.keep(this.add.rectangle(-BLEED, h - 36, wide, 40, palette.ridgeFar).setOrigin(0, 0).setDepth(2.1));
    this.keep(this.add.rectangle(-BLEED, h - 21, wide, 25, palette.ridgeNear).setOrigin(0, 0).setDepth(3.1));
    this.bed = this.keep(
      this.add
        .tileSprite(-BLEED, h + 6, wide, 44, "sa-water", water === "lake" ? "bed_lake" : "bed_sea")
        .setOrigin(0, 1)
        .setTint(palette.frontTint)
        .setDepth(8),
    );

    const caustic = (y: number, top: number, foot: number, depth: number, high: number) =>
      this.caustics.push(
        this.keep(
          this.add
            .tileSprite(-BLEED, y, wide, high, "sa-water", "caustic")
            .setOrigin(0, 0)
            .setTint(palette.caustic)
            .setAlpha(top, top, foot, foot)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(depth),
        ),
      );
    caustic(surface + 1, 0.2, 0, 1.5, 34);
    caustic(h - 34, 0.05, 0.16, 8.2, 36);

    this.waves = this.keep(this.add.graphics().setDepth(12));
    this.rain = this.keep(this.add.graphics().setDepth(12.1));
    this.keep(
      this.add
        .image(-BLEED, -BLEED, this.painted("vignette", wide, h + BLEED * 2, paintVignette))
        .setOrigin(0, 0)
        .setDepth(14),
    );
  }

  private prop(frame: string, x: number, foot: number, depth: number, near: number, tint: number, sway = false): Phaser.GameObjects.Image {
    const image = this.keep(
      this.add
        .image(x, foot, "sa-water", sway ? `${frame}_0` : frame)
        .setOrigin(0.5, 1)
        .setTint(tint)
        .setDepth(depth),
    );
    this.scenery.push({ image, x, near, sway: sway ? frame : undefined, phase: this.random() * SWIM_FRAMES });
    return image;
  }

  /** Weeds, rocks and wreckage, thick at the sides and thin in the middle, where the fish is. */
  private buildScenery(): void {
    const { w, h, palette, options } = this;
    const lake = options.water === "lake";
    const span = w + 180;
    const roll = this.random;
    const back = palette.backTint;
    const front = palette.frontTint;
    const bedTop = h - 30;

    const tall = lake ? ["kelp2", "grass1"] : ["kelp1", "kelp2"];
    const low = lake ? ["grass1", "grass2", "grass3"] : ["grass3", "grass2"];
    const stones = lake ? ["rock0", "rock1", "rock2", "log"] : ["reef0", "reef1", "rock1", "coral0", "coral1", "fan"];

    // Behind the fish.
    for (let x = -80; x < w + 90; x += 22 + roll() * 16) {
      const middle = Math.abs(x - this.centreX) < this.netW * 0.45;
      if (middle && roll() < 0.6) continue;
      const kinds = middle || roll() < 0.45 ? low : tall;
      this.prop(kinds[Math.floor(roll() * kinds.length)], x, bedTop + 4 + roll() * 4, 4 + roll() * 0.5, 0.55, back, true);
    }
    // One thing worth looking at on the bottom, most fights.
    const sight = lake ? ["rowboat", "chest", "log"] : ["rowboat", "anchor", "barrel", "chest"];
    const sightX = this.centreX + (roll() < 0.5 ? -1 : 1) * (this.netW * 0.5 + 34);
    this.prop(sight[Math.floor(roll() * sight.length)], sightX, bedTop + 9, 4.7, 0.7, back);
    // On the bed, level with the fish.
    for (let x = -80; x < w + 90; x += 30 + roll() * 34) {
      const middle = Math.abs(x - this.centreX) < this.netW * 0.5;
      const kind = roll() < 0.5 ? stones : low;
      const frame = kind[Math.floor(roll() * kind.length)];
      if (middle && !["rock2", "reef1", "grass3", "rock1"].includes(frame)) continue;
      this.prop(frame, x, bedTop + 10 + roll() * 5, 8.4 + roll() * 0.4, 1, front, kind === low);
    }
    if (!lake) this.prop("star_sea", roll() * w, h - 8, 8.9, 1, front);
    // Dark weeds right against the lens, in the corners.
    for (let x = -80; x < span - 80; x += 26 + roll() * 20) {
      if (x > w * 0.16 && x < w * 0.86) continue;
      this.prop(lake ? "grass1" : "grass2", x, h + 36, 13, 1.6, palette.lensTint, true);
    }
    // Lily pads float over the lake. The harbour has its pier.
    if (lake) {
      for (let x = -70; x < w + 80; x += 44 + roll() * 60) {
        if (Math.abs(x - this.centreX) < 60) continue;
        const pad = this.prop(roll() < 0.5 ? "lily1" : "lily2", x, 0, 5.6, 0.85, front, true);
        pad.setOrigin(0.5, 0).setY(this.surface - 4);
      }
    } else {
      for (const [at, tint, depth, near] of [[0.1, back, 3.6, 0.5], [0.9, back, 3.6, 0.5], [0.985, front, 4.8, 0.75]] as const) {
        const post = this.keep(
          this.add
            .tileSprite(w * at, this.surface - 14, 18, h - this.surface - 8, "sa-water", "piling")
            .setOrigin(0.5, 0)
            .setTint(tint)
            .setDepth(depth),
        );
        this.scenery.push({ image: post as unknown as Phaser.GameObjects.Image, x: w * at, near, phase: 0 });
      }
    }
  }

  /** Everything alive or drifting that is not the fish on the line. */
  private buildLife(): void {
    const { w, h, palette, surface } = this;
    const roll = this.random;
    for (let i = 0; i < 30; i += 1) {
      const near = 0.3 + roll() * 1.1;
      const image = this.keep(this.add.image(0, 0, "sa-water", "dot").setTint(palette.foam).setAlpha(0.16 + near * 0.2).setDepth(near > 1 ? 10.5 : 3.8));
      this.motes.push({ image, x: roll() * w, y: surface + roll() * (h - surface), near, phase: roll() * 6 });
    }
    this.school = { x: -40, y: surface + (h - surface) * (0.24 + roll() * 0.3), vx: 9, scare: 0 };
    for (let i = 0; i < 9; i += 1) {
      const image = this.keep(this.add.image(0, 0, "sa-water", "minnow_0").setTint(palette.ridgeNear).setAlpha(0.85).setDepth(2.6));
      this.minnows.push({ image, dx: -(i % 5) * 13 - roll() * 8, dy: (roll() - 0.5) * 34, phase: roll() * 6 });
    }
    for (let i = 0; i < 40; i += 1) {
      const image = this.keep(this.add.image(0, 0, "sa-water", "bubble0").setVisible(false).setDepth(10.6));
      this.bubbles.push({ image, vx: 0, vy: 0, wobble: 0, live: false });
    }
    for (let i = 0; i < 14; i += 1) {
      this.sparks.push(this.keep(this.add.image(0, 0, "sa-water", "spark").setVisible(false).setDepth(10.8).setBlendMode(Phaser.BlendModes.ADD)));
    }

    const art = fishArt[this.options.species];
    const swimmer = (depth: number) =>
      this.keep(
        this.add
          .image(this.centreX, 0, "sa-fish", `${this.options.species}_0`)
          .setOrigin(art.middle[0] / art.w, art.middle[1] / art.h)
          .setDepth(depth),
      );
    this.ghosts = [swimmer(6.8), swimmer(6.9)];
    for (const ghost of this.ghosts) ghost.setVisible(false).setTint(palette.under);
    this.fish = swimmer(7);
    if (this.light !== "day") this.fish.setTint(this.light === "night" ? 0xc4d2f2 : 0xfff0dc);
    if (this.state.net) return;
    this.rodZone = this.keep(this.add.graphics().setDepth(6));
    this.line = this.keep(this.add.graphics().setDepth(7.1));
    this.hook = this.keep(this.add.image(0, 0, "sa-water", "hook").setOrigin(0.5, 0).setDepth(7.2).setVisible(false));
  }

  private buildNet(): void {
    const { netW, centreX } = this;
    const left = centreX - netW / 2;
    this.netGlow = this.keep(this.add.rectangle(left, 0, netW, 10, 0xfff2b0, 0).setOrigin(0, 0).setDepth(6));
    this.netMesh = this.keep(this.add.tileSprite(left, 0, netW, 10, "sa-water", "mesh").setOrigin(0, 0).setDepth(8.9));
    this.netFloats = this.keep(this.add.tileSprite(left, 0, netW, 9, "sa-water", "cork").setOrigin(0, 0.5).setDepth(9));
    this.netLeads = this.keep(this.add.tileSprite(left, 0, netW, 7, "sa-water", "lead").setOrigin(0, 0.5).setDepth(9));
    this.netPoles = [left, left + netW].flatMap((x) => [
      this.keep(this.add.image(x, 0, "sa-water", "pole").setOrigin(0.5, 0).setDepth(9.05)),
      this.keep(this.add.image(x, 0, "sa-water", "cap").setOrigin(0.5, 0.5).setDepth(9.1)),
      this.keep(this.add.image(x, 0, "sa-water", "cap").setOrigin(0.5, 0.5).setDepth(9.1)),
    ]);
  }

  /** Words at the screen's own size: `size` is in CSS pixels. */
  private words(x: number, y: number, text: string, size: number, colour: string, stroke = 0): Phaser.GameObjects.Text {
    const { dpr, fontFamily } = this.options;
    return this.keep(
      this.add
        .text(x, y, text, {
          fontFamily: fontFamily ?? FALLBACK_FONT_STACK,
          fontSize: `${Math.round(size * dpr)}px`,
          fontStyle: "700",
          color: colour,
          stroke: INK,
          strokeThickness: Math.round(stroke * dpr),
        })
        // Letter by letter: the pixel font's joined "fi" reads as an A.
        .setLetterSpacing(Math.max(1, Math.round(size * dpr * 0.04)))
        .setScale(1 / this.zoomBy),
    );
  }

  /** A paper label like the ones along the top of the farm. */
  private plate(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    g.fillStyle(WOOD_INK, 1).fillRect(x + 1, y, w - 2, h).fillRect(x, y + 1, w, h - 2);
    g.fillStyle(PAPER_EDGE, 1).fillRect(x + 1, y + 1, w - 2, h - 2);
    g.fillStyle(PAPER, 1).fillRect(x + 2, y + 2, w - 4, h - 4);
    g.fillStyle(PAPER_LIGHT, 1).fillRect(x + 2, y + 2, w - 4, 1);
  }

  private buildHud(): void {
    const { options, safe } = this;
    this.hud = this.keep(this.add.container(0, 0).setDepth(20));

    // The fish's name and how rare it is.
    const def = FISH[options.species];
    const name = this.words(0, 0, options.legend ? LEGENDS[options.water].name : options.known ? def.label : "???", 24, "#3a2230");
    const g = this.keep(this.add.graphics());
    const x = Math.round(5 + safe.left);
    const y = Math.round(5 + safe.top);
    const starsW = FISH_RARITIES.length * 9;
    const plateW = Math.round(Math.max(name.displayWidth, starsW) + 12);
    const nameH = Math.round(name.displayHeight);
    this.plate(g, x, y, plateW, nameH + 17);
    name.setPosition(x + 6, y + 3);
    this.hud.add([g, name]);
    for (let i = 0; i < FISH_RARITIES.length; i += 1) {
      const star = this.keep(this.add.image(x + 6 + i * 9, y + nameH + 4, "sa-water", i < rarityStars(def.rarity) ? "star" : "star_off").setOrigin(0, 0));
      this.hud.add(star);
    }

    // The tube that fills as the fish comes in, right beside the net where the eye already is.
    this.tubeX = Math.round(this.centreX - this.netW / 2 - (this.w < 260 ? 18 : 26));
    const tubeTop = this.ceilY - 2;
    const high = Math.floor((this.floorY - tubeTop - 20) / 16) * 16 + 28;
    const top = this.floorY - high + 6;
    this.tubeTop = top + 10;
    this.tubeH = high - 18;
    const middle = this.keep(this.add.tileSprite(this.tubeX, top + 14, 20, high - 28, "sa-water", "tube_mid").setOrigin(0.5, 0));
    const upper = this.keep(this.add.image(this.tubeX, top, "sa-water", "tube_top").setOrigin(0.5, 0));
    const lower = this.keep(this.add.image(this.tubeX, top + high - 14, "sa-water", "tube_bottom").setOrigin(0.5, 0));
    this.tubeFill = this.keep(this.add.rectangle(this.tubeX, 0, 10, 10, 0x6fd04a).setOrigin(0.5, 1));
    this.tubeShade = this.keep(this.add.rectangle(this.tubeX + 4, 0, 2, 10, 0x000000, 0.22).setOrigin(0.5, 1));
    this.tubeLid = this.keep(this.add.rectangle(this.tubeX, 0, 10, 2, 0xffffff, 0.5).setOrigin(0.5, 0));
    this.tubeShine = this.keep(this.add.rectangle(this.tubeX - 3, 0, 2, 10, 0xffffff, 0.45).setOrigin(0.5, 1));
    this.tubeCap = this.keep(this.add.image(this.tubeX, 0, "sa-water", "bubble1").setOrigin(0.5, 0.5));
    this.hud.add([middle, upper, lower, this.tubeFill, this.tubeShade, this.tubeLid, this.tubeShine, this.tubeCap]);

    // A fixed readout below the playable water. Keeping the instruction
    // and progress together prevents the net timer hiding a low fish.
    const unit = options.dpr / this.zoomBy;
    const w = Math.min(this.w - safe.left - safe.right - 12, 390 * unit);
    const h = 38 * unit;
    const countW = (this.state.net ? 98 : 68) * unit;
    const base = this.keep(this.add.graphics());
    base.fillStyle(0x141e2e, 0.97).fillRoundedRect(0, 0, w, h, 5);
    base.lineStyle(1, 0xe7b973).strokeRoundedRect(0, 0, w, h, 5);
    base.lineStyle(1, 0x658793).lineBetween(w - countW, 6 * unit, w - countW, h - 6 * unit);
    this.cueWidth = w - countW - 12 * unit;
    this.cue = this.words((w - countW) / 2, h / 2, "", 17, "#fff4dc").setOrigin(.5);
    this.counter = this.words(w - countW / 2, h / 2, "", 16, "#ffdf90").setOrigin(.5);
    this.guide = this.keep(this.add.container((this.w + safe.left - safe.right - w) / 2,
      this.h - safe.bottom - h - 6 * unit, [base, this.cue, this.counter]));
    this.hud.add(this.guide);
    this.updateGuide();

    this.alertMark = this.words(0, 0, "!", 34, "#ffd84a", 6).setOrigin(0.5, 1).setDepth(19).setVisible(false);
    this.banner = this.words(this.centreX, Math.round(this.surface + (this.floorY - this.surface) * 0.42), "", 44, "#ffe07a", 8)
      .setOrigin(0.5, 0.5)
      .setDepth(22)
      .setAlpha(0);
  }

  /** The phone's notch and home bar, in art pixels. */
  private safeArea(): { left: number; right: number; top: number; bottom: number } {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    document.body.appendChild(probe);
    const style = getComputedStyle(probe);
    const k = this.options.dpr / this.zoomBy;
    const px = (value: string): number => (parseFloat(value) || 0) * k;
    const out = { left: px(style.paddingLeft), right: px(style.paddingRight), top: px(style.paddingTop), bottom: px(style.paddingBottom) };
    probe.remove();
    return out;
  }

  // ------------------------------------------------------------------- playing

  /** Canvas y of a track position. 0 is the bottom, 1 the top: the pure module's own convention. */
  private yFor(pos: number): number {
    return this.floorY - pos * (this.floorY - this.ceilY);
  }

  private fishY(): number {
    return this.yFor(this.state.fishPos + FISH_MARKER_SPAN / 2);
  }

  override update(time: number, delta: number): void {
    const dt = Math.min(delta, 100) / 1000;
    const before = this.state;
    if (this.started && !this.outcome && !this.waiting) {
      if (this.game.loop.rawDelta > MAX_FRAME_MS) this.interruption ??= "frame";
      this.state = stepFishingGauge(before, delta, this.holding, this.random);
      if (!this.state.net) reelSpeed(this.holding ? 1 : 0.2);
      if (this.state.tellMs > 0 && before.tellMs === 0) this.warn();
      if (this.state.bolting && !before.bolting) this.bolt();
      if (this.state.phase !== "playing") this.resolve(this.state.phase);
    }
    this.moveWater(time, dt);
    this.drawRain(time);
    if (!this.outcome) this.moveFish(time, dt);
    this.moveTarget(time, dt);
    if (!this.state.net) this.drawLine(time);
    this.drawTube(time);
    this.moveBubbles(time, dt);
    this.updateGuide();
    if (this.started && !this.closing && !this.options.reducedMotion) {
      this.jolt = Math.max(0, this.jolt - dt * 5);
      const kick = Math.round(this.jolt * BLEED);
      const side = Math.floor(time / 40) % 2 === 0 ? 1 : -1;
      this.cameras.main.setScroll(kick * side, kick > 0 ? -side : 0);
    }
  }

  /** It shivers in place: a bolt is coming. */
  private warn(): void {
    this.alertMark.setVisible(true).setAlpha(1).setScale(0.3 / this.zoomBy);
    this.tweens.add({ targets: this.alertMark, scale: 1 / this.zoomBy, duration: 120, ease: "Back.easeOut" });
    this.tweens.add({ targets: this.alertMark, alpha: 0, delay: BOLT_TELL_MS - 60, duration: 140, onComplete: () => this.alertMark.setVisible(false) });
  }

  /** And it is off. */
  private bolt(): void {
    castSwishSound();
    this.school.scare = 1;
    this.puff(this.fish.x, this.fish.y, 9, 26);
    this.jolt = 1;
  }

  private moveWater(time: number, dt: number): void {
    const { w, h, palette, surface } = this;
    const still = this.options.reducedMotion;
    // The bottom slides by as the fish drags the line out, and back again as it is brought in.
    const covering = gaugeOverlap(this.state) > 0;
    const pull = this.outcome || !this.started ? 0 : this.state.bolting ? 62 : covering ? -11 : 18;
    this.driftV += (pull - this.driftV) * Math.min(1, dt * 3);
    if (!still) this.drift += this.driftV * dt;

    const span = w + 180;
    const frame = Math.floor(time / 170);
    for (const each of this.scenery) {
      const at = (((each.x + this.drift * each.near + 90) % span) + span) % span;
      each.image.x = Math.round(at - 90);
      if (each.sway && !still) each.image.setFrame(`${each.sway}_${Math.floor(frame + each.phase) % SWIM_FRAMES}`);
    }
    this.ridgeFar.tilePositionX = Math.round(-this.drift * 0.14);
    this.ridgeNear.tilePositionX = Math.round(-this.drift * 0.32);
    this.bed.tilePositionX = Math.round(-this.drift);
    this.caustics.forEach((sheet, i) => {
      sheet.tilePositionX = Math.round(time * 0.006 * (i === 0 ? 1 : -0.7) - this.drift * (i === 0 ? 0.3 : 1));
      sheet.tilePositionY = Math.round(Math.sin(time / 1900 + i) * 5);
    });
    for (const shaft of this.shafts) {
      shaft.image.setAlpha(shaft.alpha * (still ? 0.8 : 0.72 + 0.28 * Math.sin(time / 1500 + shaft.phase)));
    }
    for (const mote of this.motes) {
      const x = mote.x + this.drift * mote.near * 0.8 + Math.sin(time / 1700 + mote.phase) * 5;
      const y = mote.y + time * 0.0022 * mote.near;
      mote.image.setPosition(Math.round(((x % w) + w) % w), Math.round(surface + 4 + ((y - surface) % (h - surface - 30))));
    }

    this.school.scare = Math.max(0, this.school.scare - dt * 0.8);
    this.school.x += (this.school.vx + this.school.scare * 90) * dt;
    if (this.school.x > w + 100) {
      this.school.x = -20;
      this.school.y = surface + (h - surface) * (0.2 + this.random() * 0.35);
    }
    for (const minnow of this.minnows) {
      minnow.image
        .setPosition(
          Math.round(this.school.x + minnow.dx * (1 + this.school.scare) + this.drift * 0.2),
          Math.round(this.school.y + minnow.dy * (1 + this.school.scare * 0.8) + Math.sin(time / 600 + minnow.phase) * 2),
        )
        .setFrame(`minnow_${Math.floor(time / (this.school.scare > 0 ? 60 : 160) + minnow.phase) % 2}`);
    }

    // The skin of the water: a rolling line of foam with light caught under it.
    const g = this.waves.clear();
    const roll = this.started && !this.outcome ? 1.4 : 2.6;
    for (let x = -BLEED; x < w + BLEED; x += 2) {
      const y = surface + Math.round(Math.sin(x * 0.07 + time * 0.0016) * roll + Math.sin(x * 0.19 - time * 0.0023) * 0.8);
      g.fillStyle(palette.under, 0.5).fillRect(x, y, 2, 4);
      g.fillStyle(palette.foam, 0.95).fillRect(x, y - 1, 2, 1);
      if (Math.sin(x * 0.31 + time * 0.001) > 0.55) g.fillStyle(palette.foam, 0.55).fillRect(x, y + 1, 2, 1);
    }
  }

  /** Streaks over the water and pocks on it. Each drop's place comes off its number, so nothing is kept. */
  private drawRain(time: number): void {
    const g = this.rain.clear();
    if (!this.options.raining) return;
    const { palette, surface, w } = this;
    const count = Math.round(w / 7);
    for (let i = 0; i < count; i += 1) {
      const lap = time / 260 + i * 0.37;
      const x = Math.round((i * 47.3 + Math.floor(lap) * 31.7) % w);
      const k = lap % 1;
      const y = Math.round(k * (surface + 6) - 6);
      g.fillStyle(palette.foam, 0.45).fillRect(x, y, 1, Math.min(5, surface - y));
      if (k < 0.45) {
        const spread = 1 + Math.floor(k * 9);
        const at = Math.round((i * 47.3 + (Math.floor(lap) - 1) * 31.7) % w);
        g.fillStyle(palette.foam, 0.8).fillRect(at - spread, surface - 1 - (k < 0.2 ? 2 : 1), 1, 1).fillRect(at + spread, surface - 1 - (k < 0.2 ? 2 : 1), 1, 1);
      }
    }
  }

  private moveFish(time: number, dt: number): void {
    const { state } = this;
    const still = this.options.reducedMotion;
    const covering = state.net ? netReady(state) : gaugeOverlap(state) > 0;
    this.missMs = covering ? 0 : this.missMs + dt * 1000;
    // Comes toward the rod while the net is on it, pulls away when it is not.
    const wants: 1 | -1 = state.bolting || (this.missMs > 450 && this.started) ? -1 : 1;
    if (wants !== this.facing && state.tellMs === 0) {
      this.facing = wants;
      this.turn = still ? 1 : 0;
    }
    this.turn = Math.min(1, this.turn + dt * 8);
    const reach = Math.min(30, this.netW * 0.16);
    const aim = state.bolting ? -reach : covering ? reach * 0.45 : -reach * 0.5;
    this.fishDx += (aim - this.fishDx) * Math.min(1, dt * (state.bolting ? 5 : 1.8));

    const pace = state.tellMs > 0 ? 20 : state.bolting ? 19 : 7 + Math.abs(state.fishVel) * 14;
    this.swim = (this.swim + pace * dt) % SWIM_FRAMES;
    const frame = `${this.options.species}_${Math.floor(this.swim)}`;
    const shiver = state.tellMs > 0 && !still ? (Math.floor(time / 32) % 2 === 0 ? 1.5 : -1.5) : 0;
    const x = this.fishX + this.fishDx + Math.sin(time / 700) * 3;
    const y = this.fishY() + (still ? 0 : Math.sin(time / 430) * 1.2);
    // A few set angles rather than a smooth turn: a rotated pixel fish crawls otherwise.
    const slope = Math.max(-1, Math.min(1, state.fishVel / 0.5));
    const tilt = still ? 0 : Math.round(slope * 3) * -6 * this.facing;
    this.fish
      .setPosition(Math.round(x + shiver), Math.round(y))
      .setFrame(frame)
      .setScale(this.facing * Math.max(0.25, Math.abs(this.turn * 2 - 1)), 1)
      .setAngle(tilt);
    if (this.turn < 0.5) this.fish.scaleX *= -1;

    this.ghosts.forEach((ghost, i) => {
      ghost.setVisible(state.bolting && !still);
      if (!ghost.visible) return;
      ghost
        .setPosition(Math.round(x - this.facing * (i + 1) * 9), Math.round(y + state.fishVel * (i + 1) * 26))
        .setFrame(frame)
        .setScale(this.fish.scaleX, 1)
        .setAngle(tilt)
        .setAlpha(0.3 - i * 0.12);
    });
    const { h: high } = fishArt[this.options.species];
    this.alertMark.setPosition(Math.round(this.fish.x + this.facing * 12), Math.round(Math.max(this.surface + 26, y - high / 2 - 2)));

    if (time > this.nextBubble && this.started) {
      this.nextBubble = time + (state.bolting ? 70 : 520 + this.random() * 700);
      const [mx, my] = this.mouth();
      this.puff(mx, my, 1, 3);
    }
    if (covering && this.started && gaugeAccuracy(state) >= PERFECT_FIGHT && time > this.nextSpark) {
      this.nextSpark = time + 210;
      this.twinkle(this.fish.x + (this.random() - 0.5) * this.fish.width, this.fish.y + (this.random() - 0.5) * this.fish.height * 0.7);
    }
  }

  /** Where the line is tied, on the frame and tilt being shown. */
  private mouth(): [number, number] {
    const art = fishArt[this.options.species];
    const [mx, my] = art.mouth[Math.floor(this.swim) % SWIM_FRAMES];
    const dx = (mx - art.middle[0]) * this.fish.scaleX;
    const dy = my - art.middle[1];
    const cos = Math.cos(this.fish.rotation);
    const sin = Math.sin(this.fish.rotation);
    return [this.fish.x + dx * cos - dy * sin, this.fish.y + dx * sin + dy * cos];
  }

  private moveTarget(time: number, dt: number): void {
    const { state, netW, centreX } = this;
    const covering = state.net ? netReady(state) : gaugeOverlap(state) > 0 && !this.outcome;
    this.glow += ((covering ? 1 : 0) - this.glow) * Math.min(1, dt * 12);
    const high = Math.round(state.barSpan * (this.floorY - this.ceilY));
    // A dropped net sinks below the fish and lies on the bed, in front of it, so there is always something to raise.
    const top = Math.min(this.floorY - 5, Math.round(this.yFor(state.barPos + state.barSpan) + this.netLift));
    const left = Math.round(centreX - netW / 2);
    if (!state.net) {
      const zone = this.rodZone.clear();
      if (this.outcome) return;
      const colour = covering ? 0xffdd70 : 0xa3f7ff;
      zone.fillStyle(colour, 0.14 + this.glow * 0.15).fillRect(left, top, netW, high);
      for (const y of [top, top + high - 2]) {
        zone.fillStyle(0x143449, 0.8).fillRect(left, y - 1, netW, 4);
        zone.fillStyle(colour).fillRect(left, y, netW, 2);
        const tick = y === top ? y : y - 4;
        zone.fillRect(left, tick, 3, 6).fillRect(left + netW - 3, tick, 3, 6);
      }
      return;
    }
    this.netFloats.setTint(covering ? 0xffdf40 : 0xffffff);
    const warm = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0xd8e6e2),
      Phaser.Display.Color.ValueToColor(0xfff3a8),
      100,
      Math.round(this.glow * 100),
    );
    this.netMesh
      .setPosition(left, top)
      .setSize(netW, high)
      .setTint(Phaser.Display.Color.GetColor(warm.r, warm.g, warm.b))
      .setAlpha(0.34 + this.glow * 0.3);
    this.netMesh.tilePositionX = Math.round(Math.sin(time / 900) * 1.5);
    this.netGlow.setPosition(left, top).setSize(netW, high).setFillStyle(0xfff0a0, covering ? 0.42 : 0);
    this.netFloats.setPosition(left, top);
    this.netLeads.setPosition(left, top + high);
    this.netPoles.forEach((part, i) => {
      const x = left + (i < 3 ? 0 : netW);
      if (i % 3 === 0) part.setPosition(x, top).setDisplaySize(5, high);
      else part.setPosition(x, i % 3 === 1 ? top - 1 : top + high + 1);
    });
  }

  /** Extra height while a landed net goes up. */
  private netLift = 0;
  /** 1 as a bolt hits the line, dying away: the whole view knocks a pixel or two. */
  private jolt = 0;
  private rain!: Phaser.GameObjects.Graphics;
  private lineGone = false;

  private drawLine(time: number): void {
    const g = this.line.clear();
    if (this.lineGone) return;
    this.hook.setVisible(this.fish.visible);
    if (!this.fish.visible) return;
    const [mx, my] = this.mouth();
    this.hook.setPosition(Math.round(mx), Math.round(my)).setFlipX(this.fish.scaleX < 0);
    const fromX = this.centreX + Math.min(this.w * 0.42, 150);
    const covering = gaugeOverlap(this.state) > 0;
    const taut = this.state.bolting || this.state.tellMs > 0 || covering;
    const sag = taut ? 2 : 13;
    const hum = this.state.bolting && !this.options.reducedMotion ? 1.6 : 0;
    const steps = 26;
    g.fillStyle(this.palette.foam, 0.85);
    let px = fromX;
    let py = -2;
    for (let i = 1; i <= steps; i += 1) {
      const k = i / steps;
      const bow = Math.sin(k * Math.PI);
      const x = fromX + (mx - fromX) * k;
      const y = -2 + (my + 2) * k + bow * sag + (hum ? Math.sin(time * 0.09 + k * 24) * hum * bow : 0);
      this.pixelLine(g, px, py, x, y);
      px = x;
      py = y;
    }
  }

  /** A one-pixel line on the art's own grid. */
  private pixelLine(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i < steps; i += 1) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), 1, 1);
  }

  private drawTube(time: number): void {
    const { progress } = this.state;
    const worry = this.outcome === "landed" ? 0 : gaugeTension(this.state);
    const high = Math.round(progress * this.tubeH);
    const foot = this.tubeTop + this.tubeH;
    const colour = worry > 0.35 ? (Math.floor(time / 140) % 2 === 0 ? 0xf0563c : 0xc63a34) : progress > 0.75 ? 0xffd23e : 0x74d64e;
    this.tubeFill.setPosition(this.tubeX, foot).setSize(10, Math.max(1, high)).setFillStyle(colour);
    this.tubeShade.setPosition(this.tubeX + 4, foot).setSize(2, Math.max(1, high));
    this.tubeLid.setPosition(this.tubeX, foot - high).setVisible(high > 3);
    this.tubeShine.setPosition(this.tubeX - 3, foot - 1).setSize(2, Math.max(0, high - 3));
    this.tubeCap.setPosition(this.tubeX + Math.round(Math.sin(time / 260)), foot - high).setVisible(high > 3);
  }

  private updateGuide(): void {
    this.guide.setVisible(!this.outcome);
    if (this.outcome) return;
    const state = this.state;
    const net = state.net;
    const above = state.fishPos + FISH_MARKER_SPAN / 2 > state.barPos + state.barSpan / 2;
    const ready = net ? netReady(state) : gaugeOverlap(state) >= .5;
    let cue: string;
    if (net) {
      cue = this.waiting ? "Hold anywhere to lift the net" : net.resetMs ? (net.lastMiss ? "Missed! −1 sec" : "Good pull!")
        : ready ? "Release now!" : this.holding ? (above ? "Lift to the fish" : "Let the net fall") : "Hold to lift the net";
    } else {
      cue = this.waiting ? "Hold anywhere to lift the gold box" : state.elapsedMs < 1400 ? "Hold to lift · Let go to drop" : ready ? "Keep fish in gold" : above ? "Hold to reel up" : "Let go to drop";
    }
    if (cue !== this.cue.text) {
      this.cue.setText(cue).setScale(1 / this.zoomBy);
      if (this.cue.displayWidth > this.cueWidth) this.cue.setScale(this.cueWidth / this.cue.width);
    }
    const ink = ready ? "#ffdf70" : "#fff4dc";
    if (this.cue.style.color !== ink) this.cue.setColor(ink);
    const score = net ? `${net.pulls}/${net.needed} · ${Math.ceil(net.remainingMs / 1000)}s` : `${Math.round(state.progress * 100)}%`;
    if (this.counter.text !== score) this.counter.setText(score);
    const tint = net && net.remainingMs < 3000 ? "#ff9987" : "#96f3cf";
    if (this.counter.style.color !== tint) this.counter.setColor(tint);
  }

  // ------------------------------------------------------------------- effects

  private puff(x: number, y: number, count: number, spread: number): void {
    for (let i = 0; i < count; i += 1) {
      const bubble = this.bubbles.find((each) => !each.live);
      if (!bubble) return;
      const size = count > 4 ? Math.floor(this.random() * 3) : this.random() < 0.7 ? 0 : 1;
      bubble.live = true;
      bubble.vx = (this.random() - 0.5) * spread * 2;
      bubble.vy = -(16 + size * 9 + this.random() * 16) - (count > 4 ? 12 : 0);
      bubble.wobble = this.random() * 6;
      bubble.image.setFrame(`bubble${size}`).setPosition(x + (this.random() - 0.5) * spread, y + (this.random() - 0.5) * spread * 0.6).setVisible(true);
    }
  }

  private moveBubbles(time: number, dt: number): void {
    for (const bubble of this.bubbles) {
      if (!bubble.live) continue;
      bubble.vx *= 1 - dt * 2;
      const { image } = bubble;
      image.x += (bubble.vx + Math.sin(time / 170 + bubble.wobble) * 7) * dt;
      image.y += bubble.vy * dt;
      if (image.y < this.surface + 3) {
        bubble.live = false;
        image.setVisible(false);
      }
    }
  }

  private twinkle(x: number, y: number): void {
    const spark = this.sparks.find((each) => !each.visible);
    if (!spark || this.options.reducedMotion) return;
    spark.setPosition(Math.round(x), Math.round(y)).setVisible(true).setAlpha(1).setTint(0xfff0a0);
    this.tweens.add({ targets: spark, alpha: 0, y: spark.y - 6, duration: 420, onComplete: () => spark.setVisible(false) });
  }

  /** Drops thrown up off the surface, and the foam under them. */
  private splash(x: number): void {
    for (let i = 0; i < 26; i += 1) {
      const drop = this.keep(this.add.rectangle(x, this.surface, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1, this.palette.foam).setDepth(15));
      const away = (this.random() - 0.5) * 92;
      const up = 12 + this.random() * 30;
      const fall = { k: 0 };
      this.tweens.add({
        targets: fall,
        k: 1,
        duration: 420 + this.random() * 260,
        onUpdate: () => drop.setPosition(Math.round(x + away * fall.k), Math.round(this.surface - up * 4 * fall.k * (1 - fall.k))),
        onComplete: () => drop.destroy(),
      });
    }
  }

  // ------------------------------------------------------------------- the end

  /** One-way door: play the outcome out, then let the water down. */
  private resolve(phase: "landed" | "escaped"): void {
    if (this.outcome) return;
    this.outcome = phase;
    this.holding = false;
    for (const ghost of this.ghosts) ghost.setVisible(false);
    this.alertMark.setVisible(false);

    const landed = phase === "landed";
    const perfect = landed && gaugeAccuracy(this.state) >= PERFECT_FIGHT;
    this.banner.setText(landed && this.options.legend ? "Tagged & released!" : landed ? (perfect ? "Perfect catch!" : "Got it!") : "It got away");
    this.banner.setColor(landed ? (perfect ? "#fff2a0" : "#ffe07a") : "#e8eef6");
    // A narrow phone gets the same words a little smaller.
    const fit = Math.min(1, (this.w - 16) / this.banner.displayWidth);
    const size = this.banner.scale * fit;

    if (landed) this.callbacks.onLanded?.(this.options.species, gaugeAccuracy(this.state));
    else this.callbacks.onEscaped?.(this.options.species, escapeFeedback(this.state, this.interruption));

    const hold = landed ? LANDED_HOLD_MS : ESCAPED_HOLD_MS;
    if (landed && this.options.legend && !this.state.net) {
      reelStop();
      this.lineGone = true;
      this.hook.setVisible(false);
    }
    if (this.options.reducedMotion) {
      this.banner.setAlpha(1).setScale(size);
      if (!landed) this.fish.setVisible(false);
      this.time.delayedCall(hold, () => this.close());
      return;
    }
    this.banner.setScale(size * 0.4);
    this.tweens.add({ targets: this.banner, alpha: 1, scale: size, duration: 240, ease: "Back.easeOut" });
    if (landed && this.options.legend) {
      perfectCastSound();
      this.puff(this.fish.x, this.fish.y, 16, 48);
      this.fish.setScale(1, 1).setAngle(0);
      this.tweens.add({
        targets: this.fish, x: this.w + 200, duration: hold, ease: "Quad.easeIn",
        onUpdate: () => {
          this.swim = (this.swim + 0.45) % SWIM_FRAMES;
          this.fish.setFrame(`${this.options.species}_${Math.floor(this.swim)}`);
        },
      });
    } else if (landed) this.haulUp(perfect);
    else this.breakFree();
    this.time.delayedCall(hold, () => this.close());
  }

  /** The net and the fish go up together and out through the surface. */
  private haulUp(perfect: boolean): void {
    if (perfect) perfectCastSound();
    else floatPlopSound();
    this.puff(this.fish.x, this.fish.y, 14, 44);
    for (let i = 0; i < (perfect ? 14 : 7); i += 1) {
      this.twinkle(this.fish.x + (this.random() - 0.5) * this.netW * 0.9, this.fish.y + (this.random() - 0.5) * 50);
    }
    const from = this.fish.y;
    const rise = { k: 0 };
    const up = from + 70;
    this.facing = 1;
    this.fish.setScale(1, 1);
    this.tweens.add({
      targets: rise,
      k: 1,
      delay: 220,
      duration: 460,
      ease: "Cubic.easeIn",
      onUpdate: () => {
        this.netLift = -up * rise.k;
        this.swim = (this.swim + 0.35) % SWIM_FRAMES;
        this.fish
          .setFrame(`${this.options.species}_${Math.floor(this.swim)}`)
          .setY(Math.round(from - up * rise.k))
          .setAngle(-12 * Math.min(1, rise.k * 3));
      },
      onComplete: () => this.splash(this.fish.x),
    });
    this.time.delayedCall(560, () => waterSound());
  }

  /** The line snaps back up and it is gone into the dark. */
  private breakFree(): void {
    reelStop();
    if (!this.state.net) {
      this.lineGone = true;
      const [mx, my] = this.mouth();
      this.hook.setPosition(mx, my).setVisible(true);
      this.tweens.add({ targets: this.hook, y: this.surface - 20, x: mx + 30, angle: 200, duration: 620, ease: "Quad.easeIn" });
    }
    this.puff(this.fish.x, this.fish.y, 12, 30);
    castSwishSound();
    this.facing = -1;
    this.fish.setScale(-1, 1).setAngle(8);
    this.tweens.add({
      targets: this.fish,
      x: -90,
      y: Math.min(this.floorY - 10, this.fish.y + 46),
      alpha: 0.4,
      duration: 560,
      ease: "Quad.easeIn",
      onUpdate: () => {
        this.swim = (this.swim + 0.5) % SWIM_FRAMES;
        this.fish.setFrame(`${this.options.species}_${Math.floor(this.swim)}`);
      },
    });
    const sink = { k: 0 };
    this.tweens.add({ targets: sink, k: 1, duration: 600, ease: "Quad.easeIn", onUpdate: () => { this.netLift = 60 * sink.k; } });
  }

  private close(): void {
    if (this.closing) return;
    this.closing = true;
    underwaterStop();
    this.callbacks.onCovered?.(false);
    const done = (): void => {
      const { onClosed } = this.callbacks;
      this.scene.stop();
      onClosed?.();
    };
    const camera = this.cameras.main;
    if (this.options.reducedMotion) {
      done();
      return;
    }
    this.tweens.add({ targets: [this.sky, this.hud], alpha: 0, duration: 130 });
    this.tweens.add({ targets: this.banner, alpha: 0, duration: 200 });
    this.tweens.add({ targets: camera, scrollY: -this.h - 8, duration: FALL_MS, ease: "Cubic.easeIn", onComplete: done });
  }

  /**
   * Gives the fight up as a loss. The shell calls this when the player
   * closes the overlay some other way (a back press, a route change) so the
   * hook always ends in one of the two outcomes the pure module defines.
   */
  giveUp(): void {
    if (this.outcome) return;
    this.interruption = "left";
    if (!this.banner) return;
    this.state = { ...this.state, phase: "escaped", progress: 0 };
    this.resolve("escaped");
  }

  /** Press and release, exposed so the shell's own gesture layer or a test
   *  can drive the net without a real pointer. */
  hold(): void {
    if (this.outcome) return;
    this.holding = true;
    this.waiting = false;
  }

  release(): void {
    if (!this.holding) return;
    this.holding = false;
    if (!this.started || this.outcome || !this.state.net) return;
    const before = this.state;
    this.state = pullNet(before);
    if (this.state.phase !== "playing") this.resolve(this.state.phase);
    else if (this.state.progress > before.progress) {
      floatPlopSound();
      this.puff(this.fish.x, this.fish.y, 8, 20);
      this.twinkle(this.fish.x, this.fish.y);
    }
  }

  /** Where the fight stands, for a test to play it. */
  peek(): FishingGaugeState {
    return this.state;
  }

  /**
   * Host pointers and keys, capture-phase so the world scene's bubble-phase
   * listeners never see a press meant for the net. Releases are taken off
   * `window` as well: a finger that slides off the canvas mid-fight must
   * still count as letting go, or the net sticks to the ceiling.
   */
  private bindInput(): void {
    const { host } = this.options;
    const noteDelay = (event: Event): void => {
      if (event.timeStamp > 0 && performance.now() - event.timeStamp > MAX_FRAME_MS) this.interruption ??= "input";
    };
    const cancelHold = (): void => {
      if (this.holding) this.interruption ??= "cancelled";
      this.holding = false;
    };
    const down = (event: PointerEvent): void => {
      noteDelay(event);
      event.stopPropagation();
      event.preventDefault();
      this.hold();
    };
    const up = (event: PointerEvent): void => {
      event.stopPropagation();
      if (event.type === "pointercancel") return cancelHold();
      if (this.holding) noteDelay(event);
      this.release();
    };
    const presses = (event: KeyboardEvent): boolean => event.key === " " || event.key === "Enter" || event.key === "ArrowUp";
    const keyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        this.giveUp();
        return;
      }
      if (!presses(event)) return;
      if (!event.repeat) noteDelay(event);
      event.preventDefault();
      this.hold();
    };
    const keyUp = (event: KeyboardEvent): void => {
      if (!presses(event)) return;
      if (this.holding) noteDelay(event);
      this.release();
    };

    host.addEventListener("pointerdown", down, { capture: true, passive: false });
    host.addEventListener("pointerup", up, { capture: true });
    host.addEventListener("pointercancel", up, { capture: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", keyDown, { passive: false });
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", cancelHold);

    this.unbind = () => {
      host.removeEventListener("pointerdown", down, { capture: true });
      host.removeEventListener("pointerup", up, { capture: true });
      host.removeEventListener("pointercancel", up, { capture: true });
      window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", cancelHold);
    };

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.teardown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.teardown, this);
  }

  private teardown(): void {
    underwaterStop();
    this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuild, this);
    this.unbind?.();
    this.unbind = null;
  }
}

/**
 * Adds the fight over a running StackAcres game and starts it. One call is
 * the whole integration: this scene removes itself on either outcome.
 *
 * Re-launching while one is already up replaces it, so a double tap on the
 * dock cannot leave two fights stacked on the same canvas.
 */
export function launchFishingGauge(
  game: Phaser.Game,
  options: FishingGaugeSceneOptions,
  callbacks: FishingGaugeSceneCallbacks = {},
): FishingGaugeScene {
  const existing = game.scene.getScene(FISHING_GAUGE_SCENE_KEY);
  if (existing) game.scene.remove(FISHING_GAUGE_SCENE_KEY);
  const scene = new FishingGaugeScene(options, callbacks);
  game.scene.add(FISHING_GAUGE_SCENE_KEY, scene, true);
  return scene;
}
