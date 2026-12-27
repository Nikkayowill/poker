/** The Phaser side of the stalk (lib/stackacres/hunt-proximity.ts) and the shot (lib/stackacres/hunt-aim.ts), which
 *  own every rule and number. */

import * as Phaser from "phaser";
import {
  AIM_CLOSE_MS,
  AIM_LATE_GRACE_MS,
  AIM_TARGET_RADIUS,
  MIN_AIM_MS,
  MIN_HOLD_MS,
  bandHalfWidth,
  breathLeft,
  isCleanShot,
  primeShare,
  resolveAim,
  ringRadiusAt,
  type AimParams,
  type AimZone,
} from "@/lib/stackacres/hunt-aim";
import {
  abandonStalk,
  awarenessState,
  beginAim,
  createHuntProximityState,
  finishAim,
  inFocusRange, stalkAlarm,
  stepHuntProximity,
  type HuntProximityState,
  type QuarryWalk,
} from "@/lib/stackacres/hunt-proximity";
import type { HuntingWeapon, QuarrySpecies } from "@/lib/stackacres/hunting";
import type { WorldPoint } from "@/lib/stackacres/world";
import { RAMPS, hex } from "../stackacres/art-palette";
import type { HuntShotReport } from "../stackacres/world-contract";
import { ensureQuarryTexture, quarrySize } from "./quarry-sprites";

export const HUNT_SCOPE_SCENE_KEY = "stackacres-hunt-scope";

const FALLBACK_FONT_STACK =
  '"Baloo 2", ui-rounded, "SF Pro Rounded", "Segoe UI Variable Display", Nunito, system-ui, sans-serif';

const RESOLVE_HOLD_MS = 900;
const EXIT_MS = 190;

const GAUGE_WIDTH = 74;
const GAUGE_HEIGHT = 8;
const GAUGE_LIFT = 46;
const HINT_SIZE = 13;
const BANNER_SIZE = 26;
const PROMPT_SIZE = 15;
const LABEL_SIZE = 11;
const RING_RADIUS = 78;
const RING_STROKE = 4;
const TAP_RADIUS = 52;
const BREATH_WIDTH = 64;

const ANIMAL_WIDTH: Readonly<Record<QuarrySpecies, number>> = { rabbit: 34, deer: 60, boar: 54 };

const AWARENESS_COLOUR = {
  calm: () => hex(RAMPS.pine.top),
  watching: () => hex(RAMPS.straw.top),
  alert: () => hex(RAMPS.roof.top),
} as const;
const AWARENESS_LABEL = { calm: "Calm", watching: "Watching", alert: "Alert!" } as const;

export interface HuntScopeSceneOptions {
  readonly species: QuarrySpecies;
  readonly weapon: HuntingWeapon;
  readonly level: number;
  readonly assist: boolean;
  readonly seed: number;
  readonly dpr: number;
  readonly reducedMotion?: boolean;
  readonly fontFamily?: string;
  readonly random?: () => number;
  readonly getPlayerWorld: () => WorldPoint;
  readonly walk?: QuarryWalk;
  readonly worldToScreen: (point: WorldPoint) => { x: number; y: number };
}

export interface HuntScopeSceneCallbacks {
  onShot?: (report: HuntShotReport) => void;
  onLost?: () => void;
  onClosed?: () => void;
}

const BANNERS: Readonly<Record<AimZone, string>> = {
  prime: "Clean shot! Prime cut",
  clean: "Clean shot!",
  early: "Too soon. It bolted",
  late: "Too late. It bolted",
};

export class HuntScopeScene extends Phaser.Scene {
  private readonly options: HuntScopeSceneOptions;
  private callbacks: HuntScopeSceneCallbacks;
  private readonly aim: AimParams;

  private state: HuntProximityState;
  private resolved = false;

  private aimMs = 0;
  private holdStartMs: number | null = null;
  private holding = false;

  private root!: Phaser.GameObjects.Container;
  private animal!: Phaser.GameObjects.Image;
  private gaugeTrack!: Phaser.GameObjects.Graphics;
  private gaugeFill!: Phaser.GameObjects.Graphics;
  private awareness!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private ring!: Phaser.GameObjects.Graphics;
  private breath!: Phaser.GameObjects.Graphics;
  private lastQuarryX = 0;

  constructor(options: HuntScopeSceneOptions, callbacks: HuntScopeSceneCallbacks = {}) {
    super({ key: HUNT_SCOPE_SCENE_KEY });
    this.options = options;
    this.callbacks = callbacks;
    this.aim = { species: options.species, level: options.level, assist: options.assist, seed: options.seed };
    const player = options.getPlayerWorld();
    this.state = createHuntProximityState(
      options.species,
      options.weapon,
      player,
      options.random ?? Math.random,
      options.level,
      options.walk,
    );
    this.lastQuarryX = this.state.quarry.x;
  }

  create(): void {
    const px = this.options.dpr;
    const fontFamily = this.options.fontFamily ?? FALLBACK_FONT_STACK;

    const textureKey = ensureQuarryTexture(this, this.options.species);
    const size = quarrySize(this.options.species);
    this.animal = this.add.image(0, 0, textureKey).setOrigin(0.5, 0.78).setDepth(0);
    this.animal.setScale((ANIMAL_WIDTH[this.options.species] * px) / size.w);

    this.ring = this.add.graphics().setDepth(2);
    this.breath = this.add.graphics().setDepth(2);

    this.root = this.add.container(0, 0).setDepth(1).setVisible(false);
    this.gaugeTrack = this.add.graphics();
    this.gaugeFill = this.add.graphics();

    this.awareness = this.add
      .text(0, -GAUGE_HEIGHT * px - 20 * px, "Calm", {
        fontFamily,
        fontSize: `${LABEL_SIZE * px}px`,
        fontStyle: "800",
        color: RAMPS.cream.top,
        stroke: RAMPS.iron.rim,
        strokeThickness: 2 * px,
        align: "center",
      })
      .setOrigin(0.5, 1);

    this.hint = this.add
      .text(0, -GAUGE_HEIGHT * px - 6 * px, "Something's moving nearby", {
        fontFamily,
        fontSize: `${HINT_SIZE * px}px`,
        fontStyle: "700",
        color: RAMPS.cream.top,
        stroke: RAMPS.iron.rim,
        strokeThickness: 2 * px,
        align: "center",
      })
      .setOrigin(0.5, 1);

    this.prompt = this.add
      .text(0, (GAUGE_HEIGHT + 8) * px, "Tap it to take the shot", {
        fontFamily,
        fontSize: `${PROMPT_SIZE * px}px`,
        fontStyle: "800",
        color: RAMPS.gold.top,
        stroke: RAMPS.iron.rim,
        strokeThickness: 3 * px,
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setAlpha(0);

    this.banner = this.add
      .text(0, -40 * px, "", {
        fontFamily,
        fontSize: `${BANNER_SIZE * px}px`,
        fontStyle: "800",
        color: RAMPS.gold.top,
        stroke: RAMPS.pine.rim,
        strokeThickness: 5 * px,
        align: "center",
      })
      .setOrigin(0.5, 1)
      .setAlpha(0);

    this.root.add([this.gaugeTrack, this.gaugeFill, this.awareness, this.hint, this.prompt, this.banner]);

  }

  override update(_time: number, delta: number): void {
    if (this.resolved) {
      this.draw();
      return;
    }
    if (this.state.phase === "aiming") {
      this.stepAim(delta);
      this.draw();
      return;
    }

    const player = this.options.getPlayerWorld();
    const wasInRange = this.state.phase === "inRange";
    this.state = stepHuntProximity(this.state, delta, player, this.options.random ?? Math.random, this.options.walk);
    if (this.state.phase === "fled") {
      this.resolveLost();
      return;
    }
    const inRange = this.state.phase === "inRange";
    if (inRange && !wasInRange && !this.options.reducedMotion) {
      this.tweens.add({ targets: this.prompt, alpha: 1, duration: 140, ease: "Sine.easeOut" });
    } else if (!inRange && wasInRange) {
      this.prompt.setAlpha(0);
    } else if (this.options.reducedMotion) {
      this.prompt.setAlpha(inRange ? 1 : 0);
    }
    this.draw();
  }

  private stepAim(delta: number): void {
    this.aimMs += Math.min(delta, 100);
    if (this.aimMs >= AIM_CLOSE_MS + AIM_LATE_GRACE_MS) this.release(true);
  }

  pressAt(x: number, y: number): boolean {
    if (this.resolved) return false;
    if (this.state.phase === "aiming") {
      this.useDown();
      return true;
    }
    if (this.state.phase !== "inRange") return false;
    const at = this.options.worldToScreen(this.state.quarry);
    if (Math.hypot(x - at.x, y - at.y) > TAP_RADIUS) return false;
    this.openRing();
    return true;
  }

  private openRing(): void {
    const opened = beginAim(this.state);
    if (opened === this.state) return;
    this.state = opened;
    this.aimMs = 0;
    this.holdStartMs = null;
    this.holding = false;
    this.prompt.setAlpha(0);
  }

  useDown(): void {
    if (this.resolved) return;
    if (this.state.phase === "inRange") {
      this.openRing();
      return;
    }
    if (this.state.phase !== "aiming" || this.holding) return;
    this.holding = true;
    this.holdStartMs = Math.round(this.aimMs);
  }

  useUp(): void {
    if (this.resolved || this.state.phase !== "aiming" || !this.holding) return;
    this.release(false);
  }

  private release(forced: boolean): void {
    if (this.state.phase !== "aiming") return;
    if (!forced && this.aimMs < MIN_AIM_MS) {
      this.holding = false;
      this.holdStartMs = null;
      return;
    }
    const releaseMs = Math.round(forced ? AIM_CLOSE_MS + AIM_LATE_GRACE_MS + 1 : this.aimMs);
    const held = this.holdStartMs !== null && releaseMs - this.holdStartMs >= MIN_HOLD_MS;
    const holdStartMs = held ? this.holdStartMs : null;
    this.holding = false;
    const result = resolveAim(this.aim, { releaseMs, holdStartMs });
    const zone: AimZone = result.ok ? result.zone : "early";
    this.state = finishAim(this.state, isCleanShot(zone));
    this.resolveShot(zone, { releaseMs, holdStartMs, zone });
  }

  private draw(): void {
    const px = this.options.dpr;
    const anchor = this.options.worldToScreen(this.state.quarry);
    const walking = this.state.quarryMode === "moving" && this.state.phase !== "aiming";
    const frame = walking ? 1 + Math.floor(this.state.elapsedMs / 105) % 4 : 0;
    this.animal.setTexture(ensureQuarryTexture(this, this.options.species, frame));
    this.animal.setPosition(anchor.x * px, (anchor.y - (frame % 2) * 2) * px);
    if (Math.abs(this.state.quarry.x - this.lastQuarryX) > 0.05) {
      this.animal.setFlipX(this.state.quarry.x < this.lastQuarryX);
    }
    this.lastQuarryX = this.state.quarry.x;
    this.root.setPosition(anchor.x * px, (anchor.y - GAUGE_LIFT) * px).setVisible(true);

    if (this.state.phase === "aiming" || this.state.phase === "bagged") {
      this.drawRing(anchor);
    } else {
      this.ring.clear();
      this.breath.clear();
    }

    const half = (GAUGE_WIDTH * px) / 2;
    const alarm = stalkAlarm(this.state);
    const awareness = awarenessState(this.state);
    const inRange = this.state.phase === "inRange" || inFocusRange(this.state);
    const showGauge = this.state.phase !== "aiming";
    this.gaugeTrack.setVisible(showGauge);
    this.gaugeFill.setVisible(showGauge);
    this.awareness.setVisible(showGauge);

    this.gaugeTrack.clear();
    this.gaugeTrack.fillStyle(hex(RAMPS.iron.rim), 0.9);
    this.gaugeTrack.fillRoundedRect(-half, 0, GAUGE_WIDTH * px, GAUGE_HEIGHT * px, (GAUGE_HEIGHT * px) / 2);
    this.gaugeTrack.lineStyle(2 * px, hex(RAMPS.iron.top), inRange ? 1 : 0.55);
    this.gaugeTrack.strokeRoundedRect(-half, 0, GAUGE_WIDTH * px, GAUGE_HEIGHT * px, (GAUGE_HEIGHT * px) / 2);

    this.gaugeFill.clear();
    this.gaugeFill.fillStyle(AWARENESS_COLOUR[awareness](), 0.95);
    this.gaugeFill.fillRoundedRect(-half, 0, GAUGE_WIDTH * px * alarm, GAUGE_HEIGHT * px, (GAUGE_HEIGHT * px) / 2);
    this.awareness.setText(AWARENESS_LABEL[awareness]);

    if (this.resolved) return;
    if (this.state.phase === "aiming") {
      this.hint.setText(this.holding ? "Steady... let go in the green" : "Hold to steady your breath");
    } else {
      this.hint.setText(inRange ? "Close enough. Tap it" : "Get closer, and stay steady");
    }
  }

  private drawRing(anchor: { x: number; y: number }): void {
    const px = this.options.dpr;
    const cx = anchor.x * px;
    const cy = (anchor.y - 8) * px;
    const R = RING_RADIUS * px;
    const half = bandHalfWidth(this.aim);
    const primeHalf = half * primeShare(this.aim);

    const g = this.ring;
    g.clear();
    g.lineStyle(2 * px, hex(RAMPS.cream.top), 0.25);
    g.strokeCircle(cx, cy, R);
    const band = (from: number, to: number, colour: number, alpha: number) => {
      g.lineStyle(Math.max(1, (to - from) * R), colour, alpha);
      g.strokeCircle(cx, cy, ((from + to) / 2) * R);
    };
    band(AIM_TARGET_RADIUS + half, AIM_TARGET_RADIUS + half + 0.09, hex(RAMPS.roof.top), 0.35);
    band(Math.max(0.02, AIM_TARGET_RADIUS - half - 0.09), AIM_TARGET_RADIUS - half, hex(RAMPS.roof.top), 0.35);
    band(AIM_TARGET_RADIUS - half, AIM_TARGET_RADIUS + half, hex(RAMPS.pine.top), 0.6);
    if (primeHalf > 0) {
      band(AIM_TARGET_RADIUS - primeHalf, AIM_TARGET_RADIUS + primeHalf, hex(RAMPS.gold.top), 0.8);
    }

    const shown = this.state.phase === "aiming" ? this.aimMs : AIM_CLOSE_MS;
    const radius = ringRadiusAt(this.aim, Math.min(shown, AIM_CLOSE_MS), this.holdStartMs);
    const inGreen = Math.abs(radius - AIM_TARGET_RADIUS) <= half;
    g.lineStyle(RING_STROKE * px, inGreen ? hex(RAMPS.gold.top) : hex(RAMPS.cream.top), 1);
    g.strokeCircle(cx, cy, radius * R);

    const b = this.breath;
    b.clear();
    const left = this.state.phase === "aiming" ? breathLeft(this.aimMs, this.holdStartMs, this.options.level) : 0;
    const w = BREATH_WIDTH * px;
    const y = cy + R + 10 * px;
    b.fillStyle(hex(RAMPS.iron.rim), 0.85);
    b.fillRoundedRect(cx - w / 2, y, w, 6 * px, 3 * px);
    b.fillStyle(left > 0.25 ? hex(RAMPS.cream.top) : hex(RAMPS.roof.top), 1);
    b.fillRoundedRect(cx - w / 2, y, w * left, 6 * px, 3 * px);
  }

  private resolveShot(zone: AimZone, report: HuntShotReport): void {
    if (this.resolved) return;
    this.resolved = true;
    const clean = isCleanShot(zone);
    this.banner.setText(BANNERS[zone]);
    this.banner.setColor(clean ? RAMPS.gold.top : RAMPS.cream.top);
    this.hint.setText(clean ? "A clean harvest" : "Nothing was hurt. Try another trail");
    this.prompt.setAlpha(0);
    this.ring.clear();
    this.breath.clear();
    this.callbacks.onShot?.(report);
    this.finish(clean);
  }

  private resolveLost(): void {
    if (this.resolved) return;
    this.resolved = true;
    this.banner.setText("It got startled off");
    this.banner.setColor(RAMPS.cream.top);
    this.hint.setText("Try another trail");
    this.prompt.setAlpha(0);
    this.ring.clear();
    this.breath.clear();
    this.callbacks.onLost?.();
    this.finish(false);
  }

  private finish(clean: boolean): void {
    if (this.options.reducedMotion) {
      this.banner.setAlpha(1).setScale(1);
      this.animal.setAlpha(0);
      this.time.delayedCall(RESOLVE_HOLD_MS, () => this.close());
      return;
    }
    if (!clean) this.cameras.main.shake(180, 0.003);
    this.tweens.add({ targets: this.animal, alpha: 0, duration: clean ? 120 : 300 });
    this.banner.setAlpha(0).setScale(0.4);
    this.tweens.chain({
      targets: this.banner,
      tweens: [
        { alpha: 1, scale: 1.18, duration: 190, ease: "Back.easeOut" },
        { scale: 1, duration: 120, ease: "Sine.easeInOut" },
        { alpha: 0, duration: 220, delay: RESOLVE_HOLD_MS, ease: "Sine.easeIn" },
      ],
      onComplete: () => this.close(),
    });
    this.tweens.add({
      targets: this.root,
      alpha: 0,
      duration: EXIT_MS,
      delay: RESOLVE_HOLD_MS,
      ease: "Sine.easeIn",
    });
  }

  private close(): void {
    const done = this.callbacks.onClosed;
    this.scene.stop();
    done?.();
  }

  /** Ends the stalk when the player leaves another way (a menu, a route change), at no cost. */
  giveUp(): void {
    if (this.resolved) return;
    this.state = abandonStalk(this.state);
    this.resolveLost();
  }

}

export function launchHuntScope(
  game: Phaser.Game,
  options: HuntScopeSceneOptions,
  callbacks: HuntScopeSceneCallbacks = {},
): HuntScopeScene {
  const existing = game.scene.getScene(HUNT_SCOPE_SCENE_KEY);
  if (existing) game.scene.remove(HUNT_SCOPE_SCENE_KEY);
  const scene = new HuntScopeScene(options, callbacks);
  game.scene.add(HUNT_SCOPE_SCENE_KEY, scene, true);
  return scene;
}
