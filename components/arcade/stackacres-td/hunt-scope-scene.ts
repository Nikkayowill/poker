/**
 * HuntScopeScene: the Phaser side of the stalk (lib/stackacres/hunt-proximity.ts)
 * and the breath-and-aim shot (lib/stackacres/hunt-aim.ts).
 *
 * Same split FishingGaugeScene keeps: this file owns GameObjects and holds no
 * opinion about wariness, focus range, ring speed or where the green band
 * sits. Every number comes out of the two pure modules.
 *
 * NOT A MODAL. The farmer walks the open map with the joystick like anywhere
 * else. This scene draws the animal, a small awareness gauge over it, and,
 * once the player taps the animal, the closing ring. It takes no part in
 * movement.
 *
 * A SECOND SCENE rather than a manager on TopdownScene, for the same reason
 * the fishing gauge is one: it wants its own camera so the gauge sits fixed
 * in screen space above the animal, and it is added and torn down without
 * the world scene ever knowing this feature exists.
 *
 * INPUT. Tap the animal while it is in range to open the ring. While the ring
 * is up, press and hold anywhere to steady your breath and let go to shoot.
 * The Use key does the same for a keyboard (topdown-world.tsx forwards it
 * through `useDown`/`useUp`). A press at any other moment is a no-op, never
 * a miss.
 *
 * THE SERVER DECIDES. This scene shows the outcome it computes locally with
 * the same deterministic `resolveAim`, so the banner lands the instant the
 * finger lifts. It then reports only the release timing; the zone that
 * counts is replayed on the server from the attempt's own seed.
 *
 * FIXED COST: every GameObject is allocated in `create` and reused; nothing
 * here allocates per frame.
 */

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
  inFocusRange,
  markDistance,
  stalkAlarm,
  stepHuntProximity,
  type HuntProximityState,
} from "@/lib/stackacres/hunt-proximity";
import type { HuntingWeapon, QuarrySpecies } from "@/lib/stackacres/hunting";
import type { WorldPoint } from "@/lib/stackacres/world";
import { RAMPS, hex } from "../stackacres/art-palette";
import type { HuntShotReport } from "../stackacres/world-contract";
import { ensureQuarryTexture, quarrySize } from "./quarry-sprites";

export const HUNT_SCOPE_SCENE_KEY = "stackacres-hunt-scope";

/** Matches the fallback stacks in fishing-gauge-scene.ts and
 *  game-juice-manager.ts: Baloo 2 is loaded by the route, and the rounded
 *  system faces stand in for it until the swap lands. */
const FALLBACK_FONT_STACK =
  '"Baloo 2", ui-rounded, "SF Pro Rounded", "Segoe UI Variable Display", Nunito, system-ui, sans-serif';

/** How long the banner sits on screen after the shot resolves, before the
 *  scene tears itself down. Long enough to read two words. */
const RESOLVE_HOLD_MS = 900;
const EXIT_MS = 190;

/** Layout, in CSS pixels multiplied by the host's DPR at use -- the canvas
 *  is DPR times denser than the screen (see topdown-world.tsx), so a
 *  literal here is a CSS pixel like every other number a designer would
 *  quote. */
const GAUGE_WIDTH = 74;
const GAUGE_HEIGHT = 8;
const GAUGE_LIFT = 46;
const HINT_SIZE = 13;
const BANNER_SIZE = 26;
const PROMPT_SIZE = 15;
const LABEL_SIZE = 11;
/** The ring's starting radius on screen. */
const RING_RADIUS = 78;
const RING_STROKE = 4;
/** How far from the animal's centre a tap still opens the shot. */
const TAP_RADIUS = 52;
const BREATH_WIDTH = 64;

/** The animal's width on screen, by species. */
const ANIMAL_WIDTH: Readonly<Record<QuarrySpecies, number>> = { rabbit: 34, deer: 60, boar: 54 };

const AWARENESS_COLOUR = {
  calm: () => hex(RAMPS.pine.top),
  watching: () => hex(RAMPS.straw.top),
  alert: () => hex(RAMPS.roof.top),
} as const;
const AWARENESS_LABEL = { calm: "Calm", watching: "Watching", alert: "Alert!" } as const;

export interface HuntScopeSceneOptions {
  /** Which animal the server turned up. */
  readonly species: QuarrySpecies;
  readonly weapon: HuntingWeapon;
  /** Hunting level: quiets the stalk and steadies the ring. */
  readonly level: number;
  readonly assist: boolean;
  /** The attempt's seed, so the ring sways the same way on the server. */
  readonly seed: number;
  readonly dpr: number;
  readonly reducedMotion?: boolean;
  /** Baloo 2's loaded family name, when the route has it. */
  readonly fontFamily?: string;
  readonly random?: () => number;
  /** Where the farmer really is right now, in world units. Read every
   *  frame -- TopdownScene.farmerPoint() -- so the joystick keeps driving
   *  him toward the quarry while the stalk runs. */
  readonly getPlayerWorld: () => WorldPoint;
  /** A world point projected to CSS pixels relative to the canvas host --
   *  TopdownScene.screenPoint(), the same conversion every other DOM/HUD
   *  overlay on this screen already uses. */
  readonly worldToScreen: (point: WorldPoint) => { x: number; y: number };
}

export interface HuntScopeSceneCallbacks {
  /** The shot was taken, clean or not. The shell's cue to POST `take-shot`. */
  onShot?: (report: HuntShotReport) => void;
  /** The animal was startled off before a shot, or the player gave up. */
  onLost?: () => void;
  /** Fired once after either outcome, when the scene has stopped. */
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
  /** Set the moment the encounter resolves: `update` stops stepping, while
   *  the exit tween plays. */
  private resolved = false;

  /** Ring clock, only meaningful while `state.phase === "aiming"`. */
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
    );
    this.lastQuarryX = this.state.quarry.x;
  }

  /** Lets the shell swap handlers without rebuilding the scene. */
  setCallbacks(callbacks: HuntScopeSceneCallbacks): void {
    this.callbacks = callbacks;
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

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on("pointerup", () => this.useUp());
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
    this.state = stepHuntProximity(this.state, delta, player, this.options.random ?? Math.random);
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

  /* ---------------------------------------------------------------- */
  /* The shot                                                          */
  /* ---------------------------------------------------------------- */

  private stepAim(delta: number): void {
    this.aimMs += Math.min(delta, 100);
    if (this.aimMs >= AIM_CLOSE_MS + AIM_LATE_GRACE_MS) this.release(true);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.resolved) return;
    if (this.state.phase === "aiming") {
      this.useDown();
      return;
    }
    if (this.state.phase !== "inRange") return;
    const px = this.options.dpr;
    const at = this.options.worldToScreen(this.state.quarry);
    if (Math.hypot(pointer.x / px - at.x, pointer.y / px - at.y) > TAP_RADIUS) return;
    this.openRing();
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

  /**
   * Press. Out of range it does nothing. In range it opens the ring (the
   * keyboard's way of tapping the animal). With the ring up it catches the
   * breath.
   */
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

  /** Release. Lets the shot go, unless the ring has barely opened. */
  useUp(): void {
    if (this.resolved || this.state.phase !== "aiming" || !this.holding) return;
    this.release(false);
  }

  private release(forced: boolean): void {
    if (this.state.phase !== "aiming") return;
    if (!forced && this.aimMs < MIN_AIM_MS) {
      // Too soon to count: keep the ring and drop the hold, so a mashed press is no cost.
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

  /* ---------------------------------------------------------------- */
  /* Drawing                                                           */
  /* ---------------------------------------------------------------- */

  private draw(): void {
    const px = this.options.dpr;
    const anchor = this.options.worldToScreen(this.state.quarry);
    this.animal.setPosition(anchor.x * px, anchor.y * px);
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
    // The edge the ring starts from, and the red either side of the green.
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

    // The closing ring, swaying.
    const shown = this.state.phase === "aiming" ? this.aimMs : AIM_CLOSE_MS;
    const radius = ringRadiusAt(this.aim, Math.min(shown, AIM_CLOSE_MS), this.holdStartMs);
    const inGreen = Math.abs(radius - AIM_TARGET_RADIUS) <= half;
    g.lineStyle(RING_STROKE * px, inGreen ? hex(RAMPS.gold.top) : hex(RAMPS.cream.top), 1);
    g.strokeCircle(cx, cy, radius * R);

    // Breath.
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

  /* ---------------------------------------------------------------- */
  /* Endings                                                           */
  /* ---------------------------------------------------------------- */

  /** A shot was taken: say how it went, tell the shell, leave. */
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

  /** The animal got away before a shot, or the player gave up. */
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
    // A clean harvest is a cut-away: the animal is simply gone. A spooked one bolts off.
    if (clean) {
      this.tweens.add({ targets: this.animal, alpha: 0, duration: 120 });
    } else {
      const away = this.animal.flipX ? -1 : 1;
      this.tweens.add({
        targets: this.animal,
        x: this.animal.x + away * 120 * this.options.dpr,
        alpha: 0,
        duration: 420,
        ease: "Sine.easeIn",
      });
    }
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

  /**
   * Gives the encounter up. The shell calls this when the player leaves some
   * other way (a menu, a route change, walking far enough off) so a stalk
   * always ends, never left running with nobody watching. No cost: walking
   * away is allowed.
   */
  giveUp(): void {
    if (this.resolved) return;
    this.state = abandonStalk(this.state);
    this.resolveLost();
  }

  /** How far the player currently is from the quarry, in world units --
   *  exposed so the shell can decide when a wandered-off player should have
   *  their stalk auto-abandoned rather than left running forever. */
  distanceToQuarry(): number {
    return markDistance(this.state);
  }
}

/**
 * Adds the scope over a running StackAcres game and starts it. One call is
 * the whole integration: the world scene keeps rendering, keeps driving the
 * farmer off the joystick, and this scene removes itself on either outcome.
 *
 * Re-launching while one is already up replaces it, so tapping into a
 * second encounter cannot leave two stacked on the same canvas.
 */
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
