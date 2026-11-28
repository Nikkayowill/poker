import * as Phaser from "phaser";
import { ARENA, BARRELS, BARRICADE, PICKUPS } from "@/lib/stackstrike/content";
import { StackStrikeAudio } from "./stackstrike-audio";
import { recordAim, releaseShot, type AimSample } from "@/lib/stackstrike/aim";
import { PLAYER_STRIDE, playerStep, readStrain, StepCounter, cuesFor, type Cue, type CueContext } from "@/lib/stackstrike/audio";
import { lineOfSight, segmentWallHit } from "@/lib/stackstrike/geometry";
import { applyRun, loadProgress, saveProgress, type Progress, type RunResult } from "@/lib/stackstrike/progress";
import {
  accuracy,
  boardsAt,
  createState,
  currentWeapon,
  enemyDef,
  interactionFor,
  rectCentre,
  roomOpen,
  STEP_SECONDS,
  step,
  type Interaction,
} from "@/lib/stackstrike/sim";
import type { DifficultyId, EnemyState, PickupKind, PlayerInput, PropArt, Rect, SimEvent, SimState } from "@/lib/stackstrike/types";
import { BODY_ORIGIN, FRAME, frameFor, facingFor, GUN_ART, GUN_SCALE, gunBehind, handAt, LOOKS, muzzleAt, PEOPLE_SCALE, SHEETS, sheetFor, SURVIVOR } from "@/lib/stackstrike/people";
import { stickMove } from "@/lib/stackstrike/stick";
import { angleDiff, assistAim, sensedEnemies } from "@/lib/stackstrike/vision";
import { isHoundRound } from "@/lib/stackstrike/waves";

/**
 * The Phaser side of StackStrike: reads input, runs lib/stackstrike/sim.ts at
 * a fixed 60 Hz and draws what it says. No game rules in here, and no art yet:
 * everything is drawn with shapes so the feel can be judged before any sprites
 * exist.
 *
 * Built for a phone held sideways, laid out like StackAcres: fixed controls in
 * the bottom corners. Left thumb: a move stick. Right thumb: an aim pad that
 * points the gun and its red laser sight. Drag to aim, let go to fire (along the
 * aim from just before the lift, since a thumb rolls as it leaves the glass);
 * slide back to the middle first to cancel. A tap aims where it lands and fires.
 * Resting a thumb on the pad never fires. Reload and the weapon button sit around it.
 * There is no hide button: pressing into a corner is hiding. Desktop is the
 * same game with WASD, mouse, R and 1-3.
 *
 * The world is an abandoned farm at dusk, in the open: grass, a fenced lot, a
 * farmhouse and a barn, with people drawn as small pixel characters that face
 * the way they are heading and are sorted by how far down the map they stand.
 * It plays like Call of Duty's zombies: rounds of zombies come out of the country
 * and tear the boards off the gaps in the fence, and the player shoots them,
 * holds the use control to put the boards back, and spends points on guns, ammo
 * and a gate. Power-ups drop and sit for a while. Zombies just off screen get an
 * arrow on the edge. The laser is draw-only.
 *
 * The canvas is drawn at device resolution, so every screen size below is in
 * device pixels: `u` is one CSS pixel's worth.
 */

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface SceneOptions {
  /** True on a coarse-pointer device, so the touch controls show from the start. */
  touch: boolean;
  difficulty: DifficultyId;
  /** Device pixels per CSS pixel the canvas is drawn at. */
  pixelRatio: () => number;
  /** Safe-area insets in CSS pixels, for notches and rounded corners. */
  insets: () => Insets;
}

const COLORS = {
  wood: 0x8a5a2b,
  woodEdge: 0x2e1c0c,
  playerShot: 0xffe066,
  laser: 0xff3b3b,
  door: 0x4a3a22,
  doorEdge: 0xd9a441,
  hud: "#f4f1e8",
};

const ART = "/stackstrike/art";
const WORLD_ART: PropArt[] = ["barn", "farmhouse", "workshop", "pine", "tree", "bush-a", "bush-b", "bush-c", "well", "shed", "bus", "tractor-left", "tractor-right", "stump"];
/** What a zombie leaves where it falls. A bloater leaks something else. */
const KILL_COLOR: Record<string, number> = { walker: 0x8f1d22, runner: 0x8f1d22, armored: 0x8f1d22, bloater: 0x9fb23a };
const PICKUP_COLORS: Record<PickupKind, number> = { instakill: 0xff4d4d, nuke: 0xff9f43, double: 0xffe066, maxammo: 0x7ee787, carpenter: 0x63b3ff };
const PICKUP_NAMES: Record<PickupKind, string> = { instakill: "INSTA-KILL", nuke: "KABOOM", double: "DOUBLE POINTS", maxammo: "MAX AMMO", carpenter: "CARPENTER" };
const POINTER = 0xff6b5a;

/** What is drawn in front of what: the ground, then marks lying on it, then everything standing up sorted by how far down the map it is, then effects. */
const DEPTH = { ground: -1000, decals: -900, flat: -500, effects: 100000 };
/** The grass tile and the fence are drawn at twice their pixel size, like the rest of the farm art. */
const GROUND_SCALE = 2;
const FENCE_SCALE = 2;
/** A person's feet are this far below the middle of their body, which is where the hit circle is. */
const FEET = 20;
/** How thick a boarded gap is drawn, across the fence. */
const PLANK_THICKNESS = 32;
/** Pictures taller than this go see-through while someone stands behind them. */
const TALL_PROP = 110;
const ROOF_FADE = 0.4;
/** How wide each picture's shadow is, as a share of the picture. */
const SHADOW_SPREAD: Partial<Record<PropArt, number>> = { barn: 0.95, farmhouse: 0.95, workshop: 0.95, pine: 0.5, tree: 0.6, well: 0.8, bus: 0.95, "tractor-left": 0.95, "tractor-right": 0.95 };
/** Multiplied over the whole screen: the low warm light of the end of the day. */
const DUSK = 0xf2dcc0;

interface EnemySprite {
  body: Phaser.GameObjects.Image;
  last: Point;
  /** How far it has walked, which picks the step of its walk. */
  walked: number;
}

interface Roof {
  sprite: Phaser.GameObjects.Image;
  box: { x: number; y: number; w: number; h: number };
  /** Where its base meets the ground. */
  base: number;
}

/** Sizes below are CSS pixels; multiply by `u` for the canvas. */
const STICK_RADIUS = 54;
/** How big the knob is drawn. Small and faint: the thumb is the control, the glass only hints where. */
const KNOB_RADIUS = 15;
/** The aim pad is a little bigger than the move stick: the same thumb travel turns the gun through a smaller angle. */
const AIM_RADIUS = 70;
/** A thumb landing within this many pad radii of a pad uses the pad; farther out it floats from where it landed. */
const PAD_GRAB = 1.5;
/** Thumb offsets inside this share of the pad radius are ignored, so a resting thumb does not wobble the gun. */
const AIM_DEADZONE = 0.16;
/** How quickly the gun settles on where the thumb points, per second. Higher is snappier, lower is smoother. */
const AIM_SMOOTHING = 26;
/** The thumb's own jitter is averaged out: this share of the way to the new position each step. */
const THUMB_FILTER = 0.55;
const BUTTON_RADIUS = 30;
/** The pause button is small to look at and generous to hit. */
const PAUSE_RADIUS = 24;
/** Buttons are drawn smaller than they are to touch. */
const BUTTON_DRAW_RADIUS = 18;
/** A thumb has to move this far (CSS pixels) from where it landed before it counts as a drag. */
const DRAG_SLOP = 10;
/** A touch on the aim pad this short, with no drag, is a tap: one shot. */
const TAP_MS = 260;
/** A tap keeps asking to fire this long, so the weapon's cooldown cannot swallow it. */
const FIRE_BUFFER_SECONDS = 0.1;
const MAX_FRAME_SECONDS = 0.1;
const RESTART_LOCKOUT_MS = 700;
/** World units the phone view fits top to bottom: a whole room, so everyone in it is on screen. */
const PHONE_VIEW_HEIGHT = 440;
const CAMERA_FOLLOW_RATE = 12;
/** How far the laser sight reaches, in world units. */
const LASER_RANGE = 520;
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: number;
  size: number;
}

/** A thumb on the move stick or the aim pad. */
interface Pad {
  id: number;
  originX: number;
  originY: number;
  x: number;
  y: number;
  /** The thumb's position with its jitter averaged out. This is what aims. */
  fx: number;
  fy: number;
  downAt: number;
  /** Where the thumb first landed. A tap is judged from here, not from the pad's centre. */
  downX: number;
  downY: number;
  /** Moved well away from where it landed: it is aiming, not tapping. */
  dragged: boolean;
  /** Started on the pad's fixed base, rather than floating from where it landed. */
  fixed: boolean;
  /** Where the gun pointed over the last few frames, so a lift can fire from before the thumb rolled off. */
  history: AimSample[];
}

interface Point {
  x: number;
  y: number;
}

export type ButtonName = "reload" | "swap" | "use";
const BUTTON_NAMES: readonly ButtonName[] = ["reload", "swap", "use"];

interface Layout {
  u: number;
  width: number;
  height: number;
  insets: Insets;
  moveHome: Point;
  aimHome: Point;
  pauseHome: Point;
  buttons: Record<ButtonName, Point>;
}

export class StackStrikeScene extends Phaser.Scene {
  private sim: SimState;
  private accumulator = 0;
  private diedAt = 0;
  private paused = false;
  /** Paused by the player (button, P, or the tab going to the background). Separate from `paused`, which the page controls for a phone held upright. */
  private manualPause = false;
  /** Seconds the muzzle flash still shows. */
  private flash = 0;
  private touch: boolean;

  private layoutNow: Layout = {
    u: 1,
    width: 0,
    height: 0,
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    moveHome: { x: 0, y: 0 },
    aimHome: { x: 0, y: 0 },
    pauseHome: { x: 0, y: 0 },
    buttons: { reload: { x: 0, y: 0 }, swap: { x: 0, y: 0 }, use: { x: 0, y: 0 } },
  };

  /** Where the camera looks, in world units. Smoothed, and shared by the world and the dark. */
  private cam = { x: 0, y: 0 };

  private worldLayer!: Phaser.GameObjects.Layer;
  private hudLayer!: Phaser.GameObjects.Layer;
  private hudCamera!: Phaser.Cameras.Scene2D.Camera;
  /** What lies on the ground: blood and power-ups. */
  private world!: Phaser.GameObjects.Graphics;
  /** Flashes, bullets, sparks and health bars, over everything. */
  private fx!: Phaser.GameObjects.Graphics;
  private shadowGfx!: Phaser.GameObjects.Graphics;
  private playerSprite!: Phaser.GameObjects.Image;
  private playerGun!: Phaser.GameObjects.Image;
  /** Where the player was last frame, and how far they have walked, for the step of their walk. */
  private strideAt: Point | null = null;
  private playerWalked = 0;
  private roofs: Roof[] = [];
  private boardGfx = new Map<string, Phaser.GameObjects.Graphics>();
  private gateGfx = new Map<string, Phaser.GameObjects.Graphics>();
  private barrelGfx = new Map<number, Phaser.GameObjects.Graphics>();
  private buyBoards = new Map<string, Phaser.GameObjects.Graphics>();
  private buyGuns = new Map<string, Phaser.GameObjects.Image>();

  private audio!: StackStrikeAudio;
  private muted = false;
  private playerSteps = new StepCounter(PLAYER_STRIDE);
  private lastPlayerPos: Point | null = null;
  private lastWeapon = 0;
  /** The names of the last sounds played, for tests. */
  private heard: string[] = [];
  private enemySprites = new Map<number, EnemySprite>();
  private tint!: Phaser.GameObjects.Graphics;
  /** The warm light of the end of the day, multiplied over the screen, and the dark edges. */
  private dusk!: Phaser.GameObjects.Graphics;
  private vignette!: Phaser.GameObjects.Image;
  private hud!: Phaser.GameObjects.Graphics;
  private healthText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private weaponText!: Phaser.GameObjects.Text;
  private objectiveText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  /** Prices hung over the wall guns and the door. */
  private priceTags: { text: Phaser.GameObjects.Text; id: string }[] = [];
  /** The thumb on the use button, if there is one. */
  private usePointer: number | null = null;
  /** A tap on the use button that was over before the next step ran. */
  private useQueued = false;
  private bannerText!: Phaser.GameObjects.Text;
  private buttonLabels!: Record<ButtonName, Phaser.GameObjects.Text>;

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private reloadQueued = false;
  private selectQueued: number | null = null;
  /** What the use control would do right now, worked out once a frame. */
  private nearby: Interaction | null = null;
  private moveStick: Pad | null = null;
  private aimPad: Pad | null = null;
  /** Where the gun and the laser point. Stays where the thumb left it. */
  private aimAngle = 0;
  /** Seconds a tap on the aim pad still asks to fire. */
  private fireBuffer = 0;
  private hint = { text: "", left: 0 };
  /** `?fps` in the address shows the frame rate, for checking a real phone. */
  private showFps = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("fps");

  private particles: Particle[] = [];
  /** Stains left where zombies fell and barrels went off. They fade. */
  private splats: { x: number; y: number; r: number; life: number; max: number; color: number; alpha: number }[] = [];
  /** A few text objects reused for the "+100" that floats up from a kill. */
  private popups: { text: Phaser.GameObjects.Text; x: number; y: number; life: number }[] = [];
  /** Who can be made out this frame, worked out once and shared by everything that draws zombies. */
  private sensed: { enemy: EnemyState; strength: number }[] = [];
  /** Set when frames have been slow for a while: the scene then draws cheaper (fewer particles) for the rest of the session. */
  private lowQuality = false;
  private slowFor = 0;
  private banner: { text: string; left: number; size?: number } = { text: "", left: 0 };
  private progress: Progress;
  /** What the run that just ended earned. Null while playing. */
  private result: RunResult | null = null;

  constructor(private readonly options: SceneOptions) {
    super("stackstrike");
    this.touch = options.touch;
    this.progress = loadProgress();
    this.sim = this.newRun();
  }

  /** A fresh run: a pistol, 500 points and every window boarded. */
  private newRun(): SimState {
    const seed = (Math.random() * 2 ** 31) >>> 0;
    return createState(seed, "vanguard", ARENA, this.options.difficulty);
  }

  preload(): void {
    for (const name of SHEETS) this.load.spritesheet(`sheet-${name}`, `${ART}/people/${name}.png`, { frameWidth: FRAME, frameHeight: FRAME });
    for (const id of Object.keys(GUN_ART)) this.load.image(`gun-${id}`, `${ART}/gun-${id}.png`);
    for (const art of WORLD_ART) this.load.image(`world-${art}`, `${ART}/world/${art}.png`);
    for (const name of ["grass", "fence", "post", "mud-0", "mud-1", "mud-2"]) this.load.image(`world-${name}`, `${ART}/world/${name}.png`);
    StackStrikeAudio.preload(this);
  }

  create(): void {
    const arena = this.sim.arena;
    this.cameras.main.setBackgroundColor(0x233814);
    this.cam = { x: arena.playerSpawn.x, y: arena.playerSpawn.y };

    this.worldLayer = this.add.layer();
    this.hudLayer = this.add.layer();
    this.hudLayer.setDepth(100);

    // Pixel art is drawn with hard edges at any zoom.
    for (const key of this.textures.getTextureKeys()) {
      if (key.startsWith("sheet-") || key.startsWith("gun-") || key.startsWith("world-")) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }

    this.world = this.add.graphics().setDepth(DEPTH.flat);
    this.shadowGfx = this.add.graphics().setDepth(DEPTH.decals + 2);
    this.fx = this.add.graphics().setDepth(DEPTH.effects);
    this.worldLayer.add([this.world, this.shadowGfx, this.fx]);
    this.buildWorld();
    // The first draw of the first frame needs these to exist; they are placed every frame.
    this.playerSprite = this.add.image(0, 0, `sheet-${SURVIVOR}`, 0).setOrigin(BODY_ORIGIN.x, BODY_ORIGIN.y);
    this.playerGun = this.add.image(0, 0, "gun-pistol");
    this.worldLayer.add([this.playerSprite, this.playerGun]);

    this.dusk = this.add.graphics().setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.dusk.fillStyle(DUSK, 1);
    this.dusk.fillRect(0, 0, 4096, 4096);
    const vignette = this.textures.createCanvas("vignette", 256, 256);
    if (vignette) {
      const context = vignette.getContext();
      const gradient = context.createRadialGradient(128, 128, 84, 128, 128, 182);
      gradient.addColorStop(0, "rgba(8, 4, 16, 0)");
      gradient.addColorStop(1, "rgba(8, 4, 16, 0.5)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 256, 256);
      vignette.refresh();
    }
    this.vignette = this.add.image(0, 0, "vignette").setOrigin(0, 0);
    this.tint = this.add.graphics();
    this.hud = this.add.graphics();
    const text = (): Phaser.GameObjects.Text =>
      this.add.text(0, 0, "", { fontFamily: "system-ui, sans-serif", fontStyle: "bold", color: COLORS.hud, stroke: "#000000", strokeThickness: 3 });
    this.healthText = text();
    this.statusText = text();
    this.weaponText = text().setOrigin(0.5, 1);
    this.objectiveText = text().setOrigin(1, 0).setAlign("right");
    this.bannerText = text().setOrigin(0.5).setAlign("center");
    this.promptText = text().setOrigin(0.5, 1).setAlign("center");
    for (let n = 0; n < 10; n += 1) this.popups.push({ text: text().setOrigin(0.5).setVisible(false), x: 0, y: 0, life: 0 });
    this.buttonLabels = {
      reload: text().setOrigin(0.5).setText(""),
      swap: text().setOrigin(0.5),
      use: text().setOrigin(0.5).setText("USE"),
    };
    this.hudLayer.add([
      this.dusk,
      this.vignette,
      this.tint,
      this.hud,
      this.healthText,
      this.statusText,
      this.weaponText,
      this.objectiveText,
      this.bannerText,
      this.promptText,
      ...this.popups.map((popup) => popup.text),
      ...Object.values(this.buttonLabels),
    ]);

    // The HUD is drawn by its own camera at 1:1 so the world camera's zoom never scales it.
    this.hudCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.cameras.main.ignore(this.hudLayer);
    this.hudCamera.ignore(this.worldLayer);

    this.showFirstRunHint();
    this.setupInput();
    const onHidden = (): void => {
      if (document.hidden && this.sim.status === "playing") this.setManualPause(true);
    };
    document.addEventListener("visibilitychange", onHidden);
    this.events.once("shutdown", () => document.removeEventListener("visibilitychange", onHidden));
    this.scale.on("resize", this.onResize, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.onResize, this));
    this.onResize();

    this.audio = new StackStrikeAudio(this);
    this.audio.setMuted(this.muted);
    this.audio.startMusic();
    this.lastWeapon = this.sim.player.weaponIndex;

    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __stackstrike?: unknown }).__stackstrike = {
        scene: this,
        state: () => this.sim,
        heard: () => [...this.heard],
        interaction: () => this.nearby,
      };
    }
  }

  /** On a player's very first run, the quiet before wave 1 says how the controls work. */
  private showFirstRunHint(): void {
    if (this.progress.runs > 0) return;
    this.banner = {
      text: this.touch ? "LEFT THUMB MOVES · RIGHT THUMB AIMS, LET GO TO FIRE\nHOLD USE AT A WINDOW TO REBUILD IT" : "WASD MOVES · MOUSE AIMS · CLICK FIRES\nHOLD E AT A WINDOW TO REBUILD IT",
      left: 3,
      size: 16,
    };
  }

  /** Mutes or unmutes all sound. Can be called before the scene has started. */
  setMuted(muted: boolean): void {
    this.muted = muted;
    this.audio?.setMuted(muted);
  }

  /** Freezes the fight, for a portrait phone or a menu. Held sticks are let go. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.audio?.setPaused(paused);
    this.accumulator = 0;
    if (paused) {
      this.moveStick = null;
      this.aimPad = null;
    }
  }

  /** Pauses or resumes from inside the game. Draws the paused screen once, since frames stop while it is up. */
  private setManualPause(on: boolean): void {
    if (this.manualPause === on) return;
    this.manualPause = on;
    this.audio?.setPaused(on || this.paused);
    this.accumulator = 0;
    if (on) {
      this.moveStick = null;
      this.aimPad = null;
      this.fireBuffer = 0;
      this.drawHud();
    }
  }

  /** Where a button sits, in CSS pixels. For tests. */
  buttonCentre(name: ButtonName): Point {
    const { buttons, u } = this.layoutNow;
    return { x: buttons[name].x / u, y: buttons[name].y / u };
  }

  /** Where a pad's fixed base sits, in CSS pixels. For tests. */
  padCentre(which: "move" | "aim"): Point {
    const { moveHome, aimHome, u } = this.layoutNow;
    const home = which === "move" ? moveHome : aimHome;
    return { x: home.x / u, y: home.y / u };
  }

  update(_time: number, deltaMs: number): void {
    if (this.paused || this.manualPause) return;
    const frame = Math.min(deltaMs / 1000, MAX_FRAME_SECONDS);
    // Frames slower than about 30 fps for two seconds' worth: draw cheaper.
    this.slowFor = deltaMs > 34 ? this.slowFor + frame : Math.max(0, this.slowFor - frame * 2);
    if (this.slowFor > 2) this.lowQuality = true;
    this.accumulator += frame;
    while (this.accumulator >= STEP_SECONDS) {
      this.accumulator -= STEP_SECONDS;
      const input = this.readInput();
      this.reloadQueued = false;
      this.useQueued = false;
      this.selectQueued = null;
      const before = this.sim.status;
      step(this.sim, input);
      for (const event of this.sim.events) {
        this.react(event);
        this.hear(this.cueContext(), event);
      }
      if (before !== "dead" && this.sim.status === "dead") {
        this.diedAt = this.time.now;
        this.result = applyRun(this.progress, this.sim);
        this.progress = this.result.progress;
        saveProgress(this.progress);
      }
    }

    this.updateAudio(frame);
    this.fireBuffer = Math.max(0, this.fireBuffer - frame);
    this.flash = Math.max(0, this.flash - frame);
    if (this.hint.left > 0) this.hint.left -= frame;
    this.updateParticles(frame);
    this.updateCamera(frame);
    this.sensed = sensedEnemies(this.sim.player.pos, this.sim.enemies);
    this.nearby = this.sim.status === "playing" ? interactionFor(this.sim) : null;
    this.updatePopups(frame);
    this.updateRoofs(frame);
    this.drawBarricades();
    this.syncBarrels();
    this.drawWorld();
    this.syncPeople();
    this.tint.clear();
    this.drawLaser();
    this.drawHud();
    if (this.banner.left > 0) this.banner.left -= frame;
  }

  /* ----------------------------------------------------------------- sound */

  private cueContext(): CueContext {
    const { player } = this.sim;
    return {
      weaponId: currentWeapon(this.sim).id,
      listener: player.pos,
      blocked: (point) => !lineOfSight(player.pos, point, this.sim.walls),
      roll: Math.random,
    };
  }

  private hear(ctx: CueContext, event: SimEvent): void {
    this.playCues(cuesFor(event, ctx));
  }

  private playCues(cues: Cue[]): void {
    if (cues.length === 0) return;
    this.audio.play(cues);
    for (const cue of cues) this.heard.push(cue.name);
    if (this.heard.length > 80) this.heard.splice(0, this.heard.length - 80);
  }

  /** Footsteps, the weapon swap click and the music, once per frame. */
  private updateAudio(frame: number): void {
    const { player, enemies, status } = this.sim;
    const playing = status === "playing";
    const ctx = this.cueContext();

    const moved = this.lastPlayerPos ? Math.hypot(player.pos.x - this.lastPlayerPos.x, player.pos.y - this.lastPlayerPos.y) : 0;
    this.lastPlayerPos = { x: player.pos.x, y: player.pos.y };
    if (playing && player.moving && this.playerSteps.advance(moved) > 0) this.playCues([playerStep(ctx.roll)]);

    if (player.weaponIndex !== this.lastWeapon) {
      this.lastWeapon = player.weaponIndex;
      if (playing) this.playCues([{ name: "swap", volume: 0.6, rate: 1, pan: 0, delay: 0 }]);
    }

    this.audio.update(frame, {
      hunted: enemies.length > 0,
      strain: readStrain(player.health, player.maxHealth),
      ending: status === "dead" ? "dead" : "none",
    });
  }

  /* ----------------------------------------------------------------- input */

  private setupInput(): void {
    this.input.addPointer(2);
    this.input.mouse?.disableContextMenu();

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.keys = keyboard.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,E,F") as Record<string, Phaser.Input.Keyboard.Key>;
      keyboard.on("keydown-R", () => {
        if (this.sim.status === "dead") this.restart();
        else this.reloadQueued = true;
      });
      const togglePause = (): void => {
        if (this.sim.status === "playing" || this.manualPause) this.setManualPause(!this.manualPause);
      };
      keyboard.on("keydown-P", togglePause);
      keyboard.on("keydown-ESC", togglePause);
      keyboard.on("keydown-ONE", () => (this.selectQueued = 0));
      keyboard.on("keydown-TWO", () => (this.selectQueued = 1));
    }

    this.input.on("wheel", (_pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      this.cycleWeapon(dy > 0 ? 1 : -1);
    });

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.paused) return;
      if (this.manualPause) {
        this.setManualPause(false);
        return;
      }
      if (this.sim.status === "playing" && Math.hypot(pointer.x - this.layoutNow.pauseHome.x, pointer.y - this.layoutNow.pauseHome.y) <= PAUSE_RADIUS * this.layoutNow.u) {
        this.setManualPause(true);
        return;
      }
      if (this.sim.status === "dead") {
        if (this.time.now - this.diedAt > RESTART_LOCKOUT_MS) this.restart();
        return;
      }
      if (!pointer.wasTouch) return;
      this.touch = true;

      const button = this.buttonAt(pointer.x, pointer.y);
      if (button) {
        this.pressButton(button, pointer.id);
        return;
      }

      // A thumb near a pad's base uses the pad as drawn; one farther out floats from where it landed.
      const { moveHome, aimHome, u } = this.layoutNow;
      const left = pointer.x < this.scale.width / 2;
      const home = left ? moveHome : aimHome;
      const near = Math.hypot(pointer.x - home.x, pointer.y - home.y) <= (left ? STICK_RADIUS : AIM_RADIUS) * PAD_GRAB * u;
      const pad: Pad = {
        id: pointer.id,
        originX: near ? home.x : pointer.x,
        originY: near ? home.y : pointer.y,
        x: pointer.x,
        y: pointer.y,
        fx: pointer.x,
        fy: pointer.y,
        downAt: this.time.now,
        downX: pointer.x,
        downY: pointer.y,
        dragged: false,
        fixed: near,
        history: [],
      };
      if (left) {
        if (!this.moveStick) this.moveStick = pad;
      } else if (!this.aimPad) {
        this.aimPad = pad;
        // A tap on the pad aims where it landed, so a tap off-centre shoots that way.
        this.aimFromPad(pad);
        this.sampleThumb(pad, pointer);
      }
    });

    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      for (const pad of [this.moveStick, this.aimPad]) {
        if (pad?.id === pointer.id) {
          pad.x = pointer.x;
          pad.y = pointer.y;
          // Judged here, not on the next step, so a flick that is over within a frame still counts as aiming.
          if (Math.hypot(pad.x - pad.downX, pad.y - pad.downY) > DRAG_SLOP * this.layoutNow.u) pad.dragged = true;
          if (pad === this.aimPad) this.sampleThumb(pad, pointer);
        }
      }
    });

    const release = (pointer: Phaser.Input.Pointer): void => {
      if (this.usePointer === pointer.id) this.usePointer = null;
      if (this.moveStick?.id === pointer.id) this.moveStick = null;
      if (this.aimPad?.id === pointer.id) {
        if (this.aimPad.dragged) {
          // Letting go of an aimed thumb shoots, along the aim from just before the lift (the thumb
          // rolls as it leaves the glass). Slid back to the middle, it is a cancel.
          const end = this.padVector(this.aimPad, AIM_RADIUS);
          const shot = releaseShot(this.aimPad.history, pointer.event?.timeStamp ?? performance.now(), {
            angle: Math.atan2(end.y, end.x),
            reach: Math.hypot(end.x, end.y),
          });
          if (shot) {
            this.aimAngle = shot.angle;
            this.fireBuffer = FIRE_BUFFER_SECONDS;
          }
        } else if (this.time.now - this.aimPad.downAt <= TAP_MS) {
          // A quick touch that never dragged is a tap: fire once, where it landed.
          this.fireBuffer = FIRE_BUFFER_SECONDS;
        }
        this.aimPad = null;
      }
    };
    this.input.on("pointerup", release);
    this.input.on("pointerupoutside", release);
  }

  /**
   * Remembers where the thumb was and when, stamped by the browser when the touch happened
   * rather than when a frame got round to it, so a slow frame cannot smear the lift-off lookback.
   */
  private sampleThumb(pad: Pad, pointer: Phaser.Input.Pointer): void {
    const vector = this.padVector(pad, AIM_RADIUS);
    recordAim(pad.history, {
      at: pointer.event?.timeStamp ?? performance.now(),
      angle: Math.atan2(vector.y, vector.x),
      reach: Math.hypot(vector.x, vector.y),
    });
  }

  private pressButton(name: ButtonName, pointerId: number): void {
    switch (name) {
      case "reload":
        this.reloadQueued = true;
        return;
      case "swap":
        this.cycleWeapon(1);
        return;
      case "use":
        // Held: it rebuilds a window while it is down, and buys on the touch.
        this.usePointer = pointerId;
        this.useQueued = true;
        return;
    }
  }

  private padVector(pad: Pad | null, radiusCss: number = STICK_RADIUS, filtered = false): Point {
    if (!pad) return { x: 0, y: 0 };
    const radius = radiusCss * this.layoutNow.u;
    const dx = ((filtered ? pad.fx : pad.x) - pad.originX) / radius;
    const dy = ((filtered ? pad.fy : pad.y) - pad.originY) / radius;
    const length = Math.hypot(dx, dy);
    return length > 1 ? { x: dx / length, y: dy / length } : { x: dx, y: dy };
  }

  /** Reads the controls for one step. Exposed so tests can check where a thumb or the mouse points. */
  readInput(): PlayerInput {
    const key = (name: string): number => (this.keys?.[name]?.isDown ? 1 : 0);
    let move = { x: key("D") + key("RIGHT") - key("A") - key("LEFT"), y: key("S") + key("DOWN") - key("W") - key("UP") };
    if (this.moveStick) move = stickMove(this.padVector(this.moveStick));

    const player = this.sim.player;
    let fire = this.fireBuffer > 0;

    if (this.aimPad) {
      // The gun and the laser follow the thumb wherever it is on the pad, eased so a shaky thumb does not shake the gun.
      this.aimPad.fx += (this.aimPad.x - this.aimPad.fx) * THUMB_FILTER;
      this.aimPad.fy += (this.aimPad.y - this.aimPad.fy) * THUMB_FILTER;
      this.aimFromPad(this.aimPad, false);
      const slop = DRAG_SLOP * this.layoutNow.u;
      if (Math.hypot(this.aimPad.x - this.aimPad.downX, this.aimPad.y - this.aimPad.downY) > slop) {
        this.aimPad.dragged = true;
      }
    } else if (!this.touch) {
      const pointer = this.input.mousePointer;
      const world = this.screenToWorld(pointer.x, pointer.y);
      this.aimAngle = Math.atan2(world.y - player.pos.y, world.x - player.pos.x);
      fire = fire || pointer.leftButtonDown();
    }

    // A thumb that is nearly right is helped the rest of the way. The laser and the shot both use it.
    const aim = this.assistedAim();
    return {
      move,
      aim,
      fire,
      reload: this.reloadQueued,
      interact: key("E") + key("F") > 0 || this.usePointer !== null || this.useQueued,
      selectWeapon: this.selectQueued,
    };
  }

  /**
   * Turns the gun toward where the thumb is, unless it is on the pad's centre.
   * `snap` jumps straight there (a tap), otherwise the gun eases round.
   */
  private aimFromPad(pad: Pad, snap = true): void {
    const vector = this.padVector(pad, AIM_RADIUS, !snap);
    if (Math.hypot(vector.x, vector.y) <= AIM_DEADZONE) return;
    const wanted = Math.atan2(vector.y, vector.x);
    if (snap) {
      this.aimAngle = wanted;
      return;
    }
    const blend = 1 - Math.exp(-AIM_SMOOTHING * STEP_SECONDS);
    this.aimAngle += angleDiff(this.aimAngle, wanted) * blend;
  }

  /** The thumb's aim, pulled onto a visible enemy that is nearly in the sights. */
  private assistedAim(): number {
    if (!this.touch) return this.aimAngle;
    const { player, enemies } = this.sim;
    const targets = enemies.map((enemy) => ({ pos: enemy.pos, radius: enemyDef(enemy.defId).radius }));
    return assistAim(this.aimAngle, player.pos, targets, this.sim.walls, Math.min(currentWeapon(this.sim).range, LASER_RANGE));
  }

  private cycleWeapon(direction: number): void {
    const count = this.sim.player.weaponIds.length;
    this.selectQueued = (this.sim.player.weaponIndex + direction + count) % count;
  }

  /** The button under a touch, preferring the nearest when two are close. */
  private buttonAt(x: number, y: number): ButtonName | null {
    const { buttons, u } = this.layoutNow;
    const reach = (BUTTON_RADIUS + 6) * u;
    let best: ButtonName | null = null;
    let bestDistance = Infinity;
    for (const name of BUTTON_NAMES) {
      if (name === "swap" && this.sim.player.weaponIds.length < 2) continue;
      const dist = Math.hypot(x - buttons[name].x, y - buttons[name].y);
      if (dist <= reach && dist < bestDistance) {
        best = name;
        bestDistance = dist;
      }
    }
    return best;
  }

  private restart(): void {
    this.sim = this.newRun();
    for (const sprite of this.enemySprites.values()) sprite.body.destroy();
    this.enemySprites.clear();
    for (const g of this.barrelGfx.values()) g.destroy();
    this.barrelGfx.clear();
    this.strideAt = null;
    this.result = null;
    this.audio.reset();
    this.playerSteps.reset();
    this.lastPlayerPos = null;
    this.lastWeapon = this.sim.player.weaponIndex;
    this.aimAngle = 0;
    this.fireBuffer = 0;
    this.usePointer = null;
    this.useQueued = false;
    this.hint.left = 0;
    this.particles = [];
    this.splats = [];
    for (const entry of this.popups) {
      entry.life = 0;
      entry.text.setVisible(false);
    }
    this.accumulator = 0;
    this.banner.left = 0;
    this.cam = { x: this.sim.player.pos.x, y: this.sim.player.pos.y };
  }

  /* ------------------------------------------------------------------ camera */

  private get zoom(): number {
    return this.cameras.main.zoom;
  }

  /** The camera centre for a target, kept inside the arena (or centred when the view is bigger). */
  private clampCamera(x: number, y: number): Point {
    const { width, height } = this.layoutNow;
    const arena = this.sim.arena;
    const halfW = width / (2 * this.zoom);
    const halfH = height / (2 * this.zoom);
    return {
      x: arena.width <= halfW * 2 ? arena.width / 2 : Phaser.Math.Clamp(x, halfW, arena.width - halfW),
      y: arena.height <= halfH * 2 ? arena.height / 2 : Phaser.Math.Clamp(y, halfH, arena.height - halfH),
    };
  }

  private updateCamera(frame: number): void {
    const target = this.clampCamera(this.sim.player.pos.x, this.sim.player.pos.y);
    const blend = Math.min(1, CAMERA_FOLLOW_RATE * frame);
    this.cam.x += (target.x - this.cam.x) * blend;
    this.cam.y += (target.y - this.cam.y) * blend;
    const { width, height } = this.layoutNow;
    this.cameras.main.setScroll(this.cam.x - width / 2, this.cam.y - height / 2);
  }

  private worldToScreen(x: number, y: number): Point {
    const { width, height } = this.layoutNow;
    return { x: (x - this.cam.x) * this.zoom + width / 2, y: (y - this.cam.y) * this.zoom + height / 2 };
  }

  private screenToWorld(x: number, y: number): Point {
    const { width, height } = this.layoutNow;
    return { x: (x - width / 2) / this.zoom + this.cam.x, y: (y - height / 2) / this.zoom + this.cam.y };
  }

  /* --------------------------------------------------------------- reactions */

  private react(event: SimEvent): void {
    switch (event.type) {
      case "shot":
        this.burst(event.pos.x, event.pos.y, 3, 0xffe066, 60, 0.08);
        this.flash = 0.06;
        break;
      case "hit":
        this.burst(event.pos.x, event.pos.y, 5, event.target === "enemy" ? 0xc8ffb8 : 0xff4d4d, 120, 0.25);
        if (event.target === "player") {
          this.cameras.main.shake(90, 0.004);
          this.buzz(28);
        }
        break;
      case "wall":
        this.burst(event.pos.x, event.pos.y, 3, 0x9fb0c8, 80, 0.2);
        break;
      case "kill": {
        const color = KILL_COLOR[event.defId] ?? 0x8f1d22;
        this.burst(event.pos.x, event.pos.y, 12, color, 200, 0.5);
        const def = enemyDef(event.defId);
        this.addSplat(event.pos.x, event.pos.y, def.radius * 1.2, color, 0.3, 7);
        if (event.points > 0) this.popup(event.pos, `+${event.points}`, event.points > def.score ? "#ffe9a8" : "#d9ffcf", 14);
        break;
      }
      case "barrel":
        this.burst(event.pos.x, event.pos.y, 50, 0xff8a3d, 460, 0.65);
        this.addSplat(event.pos.x, event.pos.y, BARRELS.blastRadius * 0.45, 0x0b0b0b, 0.55, 14);
        this.cameras.main.shake(220, 0.008);
        this.buzz(70);
        break;
      case "burst":
        this.burst(event.pos.x, event.pos.y, this.lowQuality ? 14 : 30, 0xb7e05a, 300, 0.55);
        this.addSplat(event.pos.x, event.pos.y, event.radius * 0.5, 0x9fd13a, 0.32, 9);
        this.cameras.main.shake(120, 0.005);
        break;
      case "waveclear":
        this.banner = { text: `ROUND ${event.number} OVER`, left: 2.4, size: 26 };
        break;
      case "pickup":
        this.burst(event.pos.x, event.pos.y, 14, PICKUP_COLORS[event.kind], 150, 0.6);
        this.hint = { text: PICKUP_NAMES[event.kind], left: 1.8 };
        break;
      case "wave":
        this.banner = { text: isHoundRound(event.number) ? `ROUND ${event.number}\nSPRINTERS` : `ROUND ${event.number}`, left: 2.4, size: 30 };
        break;
      case "board":
        // Splinters, and a bigger crash when the last board goes.
        this.burst(event.pos.x, event.pos.y, event.kind === "gone" ? 18 : 7, COLORS.wood, event.kind === "gone" ? 240 : 130, 0.45);
        if (event.kind === "gone") this.cameras.main.shake(100, 0.004);
        break;
      case "buy":
        this.hint = { text: event.what === "door" ? "DOOR OPENED" : event.what === "gun" ? "NEW GUN" : "AMMO", left: 1.4 };
        this.buzz(25);
        break;
      case "denied":
        this.hint = { text: "NOT ENOUGH POINTS", left: 1.4 };
        break;
      case "maxammo":
        this.hint = { text: "MAX AMMO", left: 1.8 };
        break;
      case "carpenter":
        this.hint = { text: "CARPENTER", left: 1.8 };
        break;
      case "nuke":
        this.burst(event.pos.x, event.pos.y, 60, 0xffb347, 520, 0.7);
        this.cameras.main.shake(260, 0.01);
        this.cameras.main.flash(180, 255, 220, 160);
        this.buzz(90);
        break;
      case "dead":
        this.cameras.main.shake(300, 0.012);
        this.buzz(220);
        break;
      case "reload":
        break;
    }
  }

  /** A short buzz on phones that can do it, for hits and blasts. Not on desktop, and not for anyone who asked for less motion. */
  private buzz(ms: number): void {
    if (!this.touch || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate(ms);
  }

  private addSplat(x: number, y: number, r: number, color: number, alpha: number, life: number): void {
    this.splats.push({ x, y, r, life, max: life, color, alpha });
    if (this.splats.length > 70) this.splats.splice(0, this.splats.length - 70);
  }

  /** A short "+100" that floats up from where something fell. */
  private popup(at: Point, label: string, color: string, size: number): void {
    const free = this.popups.find((entry) => entry.life <= 0) ?? this.popups.reduce((oldest, entry) => (entry.life < oldest.life ? entry : oldest));
    free.x = at.x;
    free.y = at.y;
    free.life = 0.9;
    free.text.setText(label).setColor(color).setFontSize(Math.round(size * this.layoutNow.u)).setVisible(true);
  }

  private updatePopups(frame: number): void {
    for (const entry of this.popups) {
      if (entry.life <= 0) continue;
      entry.life -= frame;
      if (entry.life <= 0) {
        entry.text.setVisible(false);
        continue;
      }
      entry.y -= 38 * frame;
      const at = this.worldToScreen(entry.x, entry.y);
      entry.text.setPosition(at.x, at.y).setAlpha(Math.min(1, entry.life * 3));
    }
    for (const splat of this.splats) splat.life -= frame;
    this.splats = this.splats.filter((splat) => splat.life > 0);
  }

  private burst(x: number, y: number, count: number, color: number, speed: number, life: number): void {
    for (let n = 0; n < count; n += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.4 + Math.random() * 0.6);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life,
        max: life,
        color,
        size: 2 + Math.random() * 2,
      });
    }
    // The pool is capped so a long fight cannot grow it without bound.
    const cap = this.lowQuality ? 120 : 400;
    if (this.particles.length > cap) this.particles.splice(0, this.particles.length - cap);
  }

  private updateParticles(dt: number): void {
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
  }

  /* ------------------------------------------------------------------ layout */

  private onResize(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const u = Math.max(1, this.options.pixelRatio());
    const css = this.options.insets();
    const insets: Insets = { top: css.top * u, right: css.right * u, bottom: css.bottom * u, left: css.left * u };

    // Fixed controls in the bottom corners, like StackAcres: the two pads at the
    // bottom, the buttons stacked toward the right thumb's reach.
    const right = width - insets.right;
    const bottom = height - insets.bottom;
    const padY = bottom - 86 * u;
    this.layoutNow = {
      u,
      width,
      height,
      insets,
      moveHome: { x: insets.left + 100 * u, y: padY },
      aimHome: { x: right - 104 * u, y: padY },
      pauseHome: { x: right - 22 * u, y: insets.top + 86 * u },
      buttons: {
        reload: { x: right - 46 * u, y: padY - (AIM_RADIUS + 46) * u },
        swap: { x: right - 130 * u, y: padY - (AIM_RADIUS + 50) * u },
        use: { x: right - 130 * u, y: padY - (AIM_RADIUS + 50) * u - 74 * u },
      },
    };

    this.hudCamera.setSize(width, height);
    this.vignette.setDisplaySize(width, height);

    // A phone shows about one room, so everyone in it is on screen; a desktop window shows more.
    const zoom = this.touch
      ? Phaser.Math.Clamp(height / PHONE_VIEW_HEIGHT, 0.6 * u, 3 * u)
      : Phaser.Math.Clamp(Math.min(width / 1200, height / 700), 0.45 * u, 2 * u);
    this.cameras.main.setZoom(zoom);

    const small = Math.round(15 * u);
    const left = insets.left + 16 * u;
    this.healthText.setFontSize(small).setPosition(left, insets.top + 12 * u);
    this.weaponText.setFontSize(Math.round(13 * u)).setOrigin(0, 0).setPosition(left, insets.top + 54 * u);
    this.statusText.setFontSize(Math.round(12 * u)).setPosition(left, insets.top + 76 * u);
    this.objectiveText.setFontSize(small).setPosition(width - insets.right - 16 * u, insets.top + 12 * u);
    this.bannerText.setPosition(width / 2, height * 0.3);
    this.promptText.setFontSize(Math.round(14 * u)).setPosition(width / 2, height - insets.bottom - 14 * u);
    for (const name of BUTTON_NAMES) {
      this.buttonLabels[name].setFontSize(Math.round(9 * u)).setAlpha(0.6).setPosition(this.layoutNow.buttons[name].x, this.layoutNow.buttons[name].y);
    }
  }

  /* ------------------------------------------------------------------ draw */

  /** Everything that never changes: the ground, the fence, the farm, the signs on the walls and the shadows under them. */
  private buildWorld(): void {
    const arena = this.sim.arena;
    const fences = arena.fences ?? [];
    const place = <T extends Phaser.GameObjects.GameObject>(object: T): T => {
      this.worldLayer.add(object);
      return object;
    };

    place(this.add.tileSprite(0, 0, arena.width, arena.height, "world-grass").setOrigin(0, 0).setTileScale(GROUND_SCALE).setDepth(DEPTH.ground));

    // The country outside the fence is duller than the lot.
    if (fences.length > 0) {
      const left = Math.min(...fences.map((rect) => rect.x));
      const top = Math.min(...fences.map((rect) => rect.y));
      const right = Math.max(...fences.map((rect) => rect.x + rect.w));
      const bottom = Math.max(...fences.map((rect) => rect.y + rect.h));
      const outside = place(this.add.graphics().setDepth(DEPTH.ground + 1));
      outside.fillStyle(0x1d2a0e, 0.28);
      outside.fillRect(0, 0, arena.width, top);
      outside.fillRect(0, bottom, arena.width, arena.height - bottom);
      outside.fillRect(0, top, left, bottom - top);
      outside.fillRect(right, top, arena.width - right, bottom - top);
    }

    // Trampled earth where the crowd stands at each gap.
    (arena.barricades ?? []).forEach((barricade, index) => {
      const centre = rectCentre(barricade.rect);
      place(this.add.image(centre.x + barricade.normal.x * 70, centre.y + barricade.normal.y * 70, `world-mud-${index % 3}`).setScale(1.5).setDepth(DEPTH.decals));
    });

    // The farm, each picture standing on its base, and its shadow on the grass.
    const shadows = place(this.add.graphics().setDepth(DEPTH.decals + 1));
    shadows.fillStyle(0x000000, 0.24);
    for (const prop of arena.props) {
      const source = this.textures.get(`world-${prop.art}`).getSourceImage();
      const width = source.width * prop.scale;
      const height = source.height * prop.scale;
      const spread = SHADOW_SPREAD[prop.art] ?? 0.8;
      shadows.fillEllipse(prop.x + width * 0.08, prop.y - 3, width * spread, Math.max(10, width * 0.17));
      const sprite = place(this.add.image(prop.x, prop.y, `world-${prop.art}`).setOrigin(0.5, 1).setScale(prop.scale).setDepth(prop.y));
      if (height > TALL_PROP) this.roofs.push({ sprite, box: { x: prop.x - width / 2, y: prop.y - height, w: width, h: height }, base: prop.y });
    }

    for (const rect of fences) this.buildFence(rect, place);

    // The wooden gate, planks for each window, and the sign hung on the wall for each gun.
    for (const barricade of arena.barricades ?? []) {
      const horizontal = barricade.rect.w >= barricade.rect.h;
      const depth = horizontal ? barricade.rect.y + barricade.rect.h + 3 : barricade.rect.y + barricade.rect.h / 2;
      this.boardGfx.set(barricade.id, place(this.add.graphics().setDepth(depth)));
    }
    for (const door of arena.doors ?? []) {
      this.gateGfx.set(door.id, place(this.add.graphics().setDepth(door.rect.y + door.rect.h / 2)));
      const centre = rectCentre(door.rect);
      this.addPriceTag(door.id, centre.x, centre.y - 52, String(door.cost));
    }
    for (const buy of arena.buys ?? []) {
      // Over the building it hangs on, which is sorted at the foot of its wall.
      const depth = buy.face.y + 40;
      const board = place(this.add.graphics().setDepth(depth));
      board.fillStyle(0x1b2820, 0.94);
      board.fillRoundedRect(buy.face.x - 40, buy.face.y - 20, 80, 40, 5);
      board.lineStyle(2, 0xd9a441, 1);
      board.strokeRoundedRect(buy.face.x - 40, buy.face.y - 20, 80, 40, 5);
      this.buyBoards.set(buy.id, board);
      const art = GUN_ART[buy.weaponId];
      const gun = place(this.add.image(buy.face.x, buy.face.y - 5, `gun-${buy.weaponId}`).setScale(Math.min(2, 60 / (art?.w ?? 30))).setDepth(depth + 0.1));
      this.buyGuns.set(buy.id, gun);
      this.addPriceTag(buy.id, buy.face.x, buy.face.y + 12, String(buy.cost));
    }
  }

  /** One run of fence: a row of the fence picture when it runs across the screen, posts and two rails when it runs down it. */
  private buildFence(rect: Rect, place: <T extends Phaser.GameObjects.GameObject>(object: T) => T): void {
    if (rect.w >= rect.h) {
      const count = Math.max(1, Math.round(rect.w / (32 * FENCE_SCALE)));
      const width = rect.w / count;
      for (let n = 0; n < count; n += 1) {
        place(this.add.image(rect.x + n * width, rect.y + rect.h + 3, "world-fence").setOrigin(0, 1).setDisplaySize(width, 16 * FENCE_SCALE).setDepth(rect.y + rect.h + 3));
      }
      return;
    }
    const count = Math.max(1, Math.round(rect.h / 52));
    const step = rect.h / count;
    const x = rect.x + rect.w / 2;
    for (let n = 0; n <= count; n += 1) {
      const y = rect.y + n * step;
      place(this.add.image(x, y, "world-post").setOrigin(0.5, 1).setScale(FENCE_SCALE).setDepth(y + 0.1));
      if (n === 0) continue;
      for (const lift of [9, 21]) {
        place(this.add.rectangle(x, y - step / 2 - lift, 9, step, 0x8a5a2b).setStrokeStyle(1, 0x2e1c0c).setDepth(y));
      }
    }
  }

  /** A price hung in the world, over a wall gun or a gate. */
  private addPriceTag(id: string, x: number, y: number, label: string): void {
    const text = this.add
      .text(x, y, label, { fontFamily: "system-ui, sans-serif", fontStyle: "bold", fontSize: "12px", color: "#ffd98a", stroke: "#000000", strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects - 1);
    this.priceTags.push({ text, id });
    this.worldLayer.add(text);
  }

  /** Planks across every gap (a few crooked, as nailed by hand, none where a zombie has torn them off), the gate while it is shut, and a bar over a window being rebuilt. */
  private drawBarricades(): void {
    const { arena, barricades } = this.sim;
    for (const barricade of arena.barricades ?? []) {
      const g = this.boardGfx.get(barricade.id);
      if (!g) continue;
      g.clear();
      const { rect } = barricade;
      const boards = boardsAt(this.sim, barricade.id);
      const horizontal = rect.w >= rect.h;
      const slot = PLANK_THICKNESS / BARRICADE.boards;
      const centre = rectCentre(rect);
      for (let n = 0; n < boards; n += 1) {
        const skew = (((n * 7 + rect.x + rect.y) % 5) - 2) * 0.8;
        g.fillStyle(COLORS.wood, 1);
        g.lineStyle(1, COLORS.woodEdge, 1);
        if (horizontal) {
          const y = rect.y + rect.h - PLANK_THICKNESS + 3 + n * slot;
          g.fillRect(rect.x + 1, y + skew * 0.3, rect.w - 2, slot - 0.8);
          g.strokeRect(rect.x + 1, y + skew * 0.3, rect.w - 2, slot - 0.8);
        } else {
          const x = centre.x - PLANK_THICKNESS / 2 + n * slot;
          g.fillRect(x + skew * 0.3, rect.y - 8, slot - 0.8, rect.h);
          g.strokeRect(x + skew * 0.3, rect.y - 8, slot - 0.8, rect.h);
        }
      }
      const entry = barricades.find((candidate) => candidate.id === barricade.id);
      if (entry && entry.fix > 0) {
        const w = 56;
        const y = centre.y + (horizontal ? (barricade.normal.y < 0 ? 30 : -30) : 0);
        const x = centre.x + (horizontal ? 0 : barricade.normal.x < 0 ? 30 : -30);
        g.fillStyle(0x000000, 0.65);
        g.fillRect(x - w / 2, y - 4, w, 8);
        g.fillStyle(0xffd98a, 1);
        g.fillRect(x - w / 2, y - 4, w * (entry.fix / BARRICADE.fixSeconds), 8);
      }
    }
    for (const door of arena.doors ?? []) {
      const open = this.sim.doorsOpen.includes(door.id);
      this.priceTags.find((entry) => entry.id === door.id)?.text.setVisible(!open);
      const g = this.gateGfx.get(door.id);
      if (!g) continue;
      g.clear();
      if (open) continue;
      const { rect } = door;
      const x = rect.x + rect.w / 2;
      // A gate: two posts, a rail between them top and bottom, and a brace across.
      g.fillStyle(COLORS.door, 1);
      g.fillRect(x - 5, rect.y - 6, 10, rect.h);
      g.lineStyle(2, COLORS.doorEdge, 0.9);
      g.strokeRect(x - 5, rect.y - 6, 10, rect.h);
      g.lineStyle(4, COLORS.wood, 1);
      g.lineBetween(x - 8, rect.y + 2, x + 8, rect.y + rect.h - 12);
      g.lineBetween(x + 8, rect.y + 2, x - 8, rect.y + rect.h - 12);
    }
    // A wall gun's sign is bright while it is in a half of the lot the player can reach, and dim while it is behind the gate.
    for (const buy of arena.buys ?? []) {
      const here = roomOpen(this.sim, buy.room);
      this.priceTags.find((entry) => entry.id === buy.id)?.text.setVisible(here);
      this.buyBoards.get(buy.id)?.setAlpha(here ? 1 : 0.45);
      this.buyGuns.get(buy.id)?.setAlpha(here ? 1 : 0.4);
    }
  }

  /** The pictures that are tall enough to hide someone go see-through while anyone stands behind them. */
  private updateRoofs(frame: number): void {
    const behind = [this.sim.player.pos, ...this.sim.enemies.map((enemy) => enemy.pos)];
    for (const roof of this.roofs) {
      const { x, y, w } = roof.box;
      const hiding = behind.some((at) => at.x > x - 12 && at.x < x + w + 12 && at.y - 34 > y && at.y + FEET < roof.base + 2);
      const target = hiding ? ROOF_FADE : 1;
      roof.sprite.setAlpha(roof.sprite.alpha + (target - roof.sprite.alpha) * Math.min(1, 10 * frame));
    }
  }

  /** What lies on the ground (blood, the power-ups waiting to be picked up), then what flies and flashes over everything. */
  private drawWorld(): void {
    const g = this.world;
    const { projectiles, player } = this.sim;
    g.clear();

    for (const splat of this.splats) {
      const fade = splat.life / splat.max;
      g.fillStyle(splat.color, splat.alpha * Math.min(1, fade * 1.6));
      g.fillCircle(splat.x, splat.y, splat.r);
      g.fillCircle(splat.x + splat.r * 0.7, splat.y - splat.r * 0.3, splat.r * 0.45);
      g.fillCircle(splat.x - splat.r * 0.5, splat.y + splat.r * 0.6, splat.r * 0.35);
    }
    this.drawPickups(g);

    const fx = this.fx;
    fx.clear();
    if (this.flash > 0 && this.sim.status === "playing") {
      const tip = muzzleAt(player.pos, player.aim, currentWeapon(this.sim).id);
      fx.fillStyle(0xfff1a8, Math.min(1, this.flash / 0.03) * 0.9);
      fx.fillCircle(tip.x, tip.y, 7);
      fx.fillStyle(0xffffff, 0.9);
      fx.fillCircle(tip.x, tip.y, 3.5);
    }
    // While Insta-Kill lasts a red ring pulses round the player.
    if (this.sim.instaLeft > 0) {
      fx.lineStyle(3, PICKUP_COLORS.instakill, 0.5 + 0.35 * Math.sin(this.time.now / 110) ** 2);
      fx.strokeCircle(player.pos.x, player.pos.y + 6, player.radius + 11);
    }

    for (const shot of projectiles) {
      const tail = 0.025;
      fx.lineStyle(2.5, COLORS.playerShot, 1);
      fx.lineBetween(shot.pos.x - shot.vel.x * tail, shot.pos.y - shot.vel.y * tail, shot.pos.x, shot.pos.y);
    }

    for (const particle of this.particles) {
      fx.fillStyle(particle.color, particle.life / particle.max);
      fx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }

    // A bloater's burst, while it is near enough to matter; a brute's health.
    for (const enemy of this.sim.enemies) {
      const def = enemyDef(enemy.defId);
      const { x, y } = enemy.pos;
      if (def.burst && Math.hypot(x - player.pos.x, y - player.pos.y) < def.burst.radius * 3) {
        fx.lineStyle(2, 0xd2f06a, 0.25 + 0.2 * (0.5 + 0.5 * Math.sin(this.time.now / 220)));
        fx.strokeCircle(x, y, def.burst.radius);
      }
      if ((def.id === "armored" || enemy.maxHealth >= 900) && enemy.health < enemy.maxHealth) {
        const w = def.radius * 2.4;
        const top = y - def.radius - 34;
        fx.fillStyle(0x000000, 0.7);
        fx.fillRect(x - w / 2 - 1, top, w + 2, 6);
        fx.fillStyle(0xff6b6b, 1);
        fx.fillRect(x - w / 2, top + 1, w * (enemy.health / enemy.maxHealth), 4);
      }
    }
  }

  /** The power-ups on the ground, each in its own colour with a ring for how long it has left. */
  private drawPickups(g: Phaser.GameObjects.Graphics): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 220);
    for (const pickup of this.sim.pickups) {
      // Sits for a while, then blinks, faster as it runs out.
      if (pickup.left < 8 && Math.floor(pickup.left * (pickup.left < 3 ? 8 : 4)) % 2 === 0) continue;
      const color = PICKUP_COLORS[pickup.kind];
      const { x, y } = pickup.pos;
      g.fillStyle(color, 0.16 + 0.12 * pulse);
      g.fillCircle(x, y, PICKUPS.radius * 2.2);
      g.fillStyle(color, 0.95);
      g.fillCircle(x, y, PICKUPS.radius * 0.7);
      g.lineStyle(2, 0xffffff, 0.9);
      g.strokeCircle(x, y, PICKUPS.radius * 0.7);
      g.lineStyle(3, 0xffffff, 0.8);
      g.beginPath();
      g.arc(x, y, PICKUPS.radius * 0.95, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, pickup.left / PICKUPS.life), false);
      g.strokePath();
      g.fillStyle(0x10141a, 1);
      const r = PICKUPS.radius * 0.38;
      if (pickup.kind === "instakill") {
        // A skull's two eyes and jaw.
        g.fillCircle(x - r * 0.5, y - r * 0.2, r * 0.32);
        g.fillCircle(x + r * 0.5, y - r * 0.2, r * 0.32);
        g.fillRect(x - r * 0.55, y + r * 0.35, r * 1.1, r * 0.5);
      } else if (pickup.kind === "nuke") {
        g.fillCircle(x, y, r * 0.35);
        for (const a of [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]) {
          g.fillTriangle(x + Math.cos(a - 0.5) * r * 1.1, y + Math.sin(a - 0.5) * r * 1.1, x + Math.cos(a + 0.5) * r * 1.1, y + Math.sin(a + 0.5) * r * 1.1, x, y);
        }
      } else if (pickup.kind === "double") {
        // Two stacked bars: x2.
        g.fillRect(x - r, y - r * 0.9, r * 2, r * 0.6);
        g.fillRect(x - r, y + r * 0.3, r * 2, r * 0.6);
      } else if (pickup.kind === "maxammo") {
        // Three rounds standing up.
        for (const dx of [-0.8, 0, 0.8]) {
          g.fillRect(x + dx * r - r * 0.25, y - r * 0.5, r * 0.5, r * 1.3);
          g.fillCircle(x + dx * r, y - r * 0.5, r * 0.25);
        }
      } else {
        // A board with its nails.
        g.fillRect(x - r, y - r * 0.5, r * 2, r);
        g.fillStyle(color, 1);
        g.fillCircle(x - r * 0.6, y, r * 0.15);
        g.fillCircle(x + r * 0.6, y, r * 0.15);
      }
    }
  }

  /** The barrels stand up, so each is drawn at its own depth: people walk in front of one and behind it. */
  private syncBarrels(): void {
    const live = new Set<number>();
    for (const barrel of this.sim.barrels) {
      live.add(barrel.id);
      let g = this.barrelGfx.get(barrel.id);
      if (!g) {
        g = this.add.graphics();
        this.worldLayer.add(g);
        this.barrelGfx.set(barrel.id, g);
        const { x, y } = barrel.pos;
        g.fillStyle(0x000000, 0.28);
        g.fillEllipse(x + 2, y + 12, BARRELS.radius * 2.2, BARRELS.radius * 0.8);
        g.fillStyle(0x8c3a1c, 1);
        g.fillRect(x - BARRELS.radius + 1, y - 12, BARRELS.radius * 2 - 2, 24);
        g.fillEllipse(x, y + 12, BARRELS.radius * 2 - 2, 10);
        g.fillStyle(0xc4532a, 1);
        g.fillRect(x - BARRELS.radius + 3, y - 12, BARRELS.radius * 2 - 6, 22);
        g.fillStyle(0xe8793a, 1);
        g.fillEllipse(x, y - 12, BARRELS.radius * 2 - 2, 11);
        g.lineStyle(2, 0x3a1608, 1);
        g.strokeEllipse(x, y - 12, BARRELS.radius * 2 - 2, 11);
        g.lineBetween(x - BARRELS.radius + 1, y - 12, x - BARRELS.radius + 1, y + 12);
        g.lineBetween(x + BARRELS.radius - 1, y - 12, x + BARRELS.radius - 1, y + 12);
        g.fillStyle(0xffd23f, 1);
        g.fillRect(x - 2, y - 4, 4, 7);
        g.fillCircle(x, y + 7, 2);
        g.setDepth(y + 12);
      }
    }
    for (const [id, g] of this.barrelGfx) {
      if (live.has(id)) continue;
      g.destroy();
      this.barrelGfx.delete(id);
    }
  }

  /**
   * The survivor and every zombie: a picture of a person facing the nearest of four ways, walking when they
   * move. Each is sorted by how far down the map it stands, so whoever is lower is drawn in front. The gun
   * is a small drawing held in the hands, turned to the exact aim.
   */
  private syncPeople(): void {
    const { player, enemies } = this.sim;
    const shadows = this.shadowGfx;
    shadows.clear();
    shadows.fillStyle(0x000000, 0.3);

    const moved = this.strideAt ? Math.hypot(player.pos.x - this.strideAt.x, player.pos.y - this.strideAt.y) : 0;
    this.strideAt = { x: player.pos.x, y: player.pos.y };
    this.playerWalked += moved;
    const depth = player.pos.y + FEET;
    this.playerSprite
      .setFrame(frameFor(facingFor(player.aim), this.playerWalked, player.moving))
      .setPosition(player.pos.x, player.pos.y)
      .setScale(PEOPLE_SCALE)
      .setDepth(depth);
    if (player.hurt > 0) this.playerSprite.setTintFill(0xff8080);
    else this.playerSprite.clearTint();
    shadows.fillEllipse(player.pos.x, player.pos.y + FEET - 2, 30, 11);

    const gunId = GUN_ART[this.currentGunId()] ? this.currentGunId() : "smg";
    const art = GUN_ART[gunId];
    const hand = handAt(player.aim);
    this.playerGun
      .setTexture(`gun-${gunId}`)
      .setOrigin(art.grip.x / art.w, art.grip.y / art.h)
      .setPosition(player.pos.x + hand.x, player.pos.y + hand.y)
      .setRotation(player.aim)
      .setScale(GUN_SCALE)
      .setFlipY(Math.cos(player.aim) < 0)
      .setDepth(depth + (gunBehind(player.aim) ? -0.5 : 0.5));
    if (player.hurt > 0) this.playerGun.setTintFill(0xff8080);
    else this.playerGun.clearTint();

    for (const enemy of enemies) {
      let sprite = this.enemySprites.get(enemy.id);
      if (!sprite) {
        const body = this.add.image(0, 0, `sheet-${sheetFor(enemy.defId, enemy.id)}`, 0).setOrigin(BODY_ORIGIN.x, BODY_ORIGIN.y);
        this.worldLayer.add(body);
        sprite = { body, last: { ...enemy.pos }, walked: enemy.id * 13 };
        this.enemySprites.set(enemy.id, sprite);
      }
      const step = Math.hypot(enemy.pos.x - sprite.last.x, enemy.pos.y - sprite.last.y);
      sprite.last = { ...enemy.pos };
      sprite.walked += step;
      const scale = LOOKS[enemy.defId]?.scale ?? PEOPLE_SCALE;
      sprite.body
        .setFrame(frameFor(facingFor(enemy.facing), sprite.walked, step > 0.05 && !enemy.breaching))
        .setPosition(enemy.pos.x, enemy.pos.y)
        .setScale(scale)
        .setDepth(enemy.pos.y + FEET * (scale / PEOPLE_SCALE));
      if (enemy.hurt > 0) sprite.body.setTintFill(0xffffff);
      else if (enemy.defId === "bloater") sprite.body.setTint(0xe2ffb4);
      else sprite.body.clearTint();
      shadows.fillEllipse(enemy.pos.x, enemy.pos.y + FEET * (scale / PEOPLE_SCALE) - 2, 30 * (scale / PEOPLE_SCALE), 11 * (scale / PEOPLE_SCALE));
    }

    const alive = new Set(enemies.map((enemy) => enemy.id));
    for (const [id, sprite] of this.enemySprites) {
      if (alive.has(id)) continue;
      sprite.body.destroy();
      this.enemySprites.delete(id);
    }
  }

  private currentGunId(): string {
    return currentWeapon(this.sim).id;
  }

  /**
   * A laser sight, so a thumb on a phone can see where a shot will go. It is
   * drawn only on this screen: the sim never reads it, so no zombie reacts to it.
   * Stops at the first wall.
   */
  private drawLaser(): void {
    const { player } = this.sim;
    if (this.sim.status !== "playing") return;
    const reach = Math.min(currentWeapon(this.sim).range, LASER_RANGE);
    const from = {
      x: player.pos.x + Math.cos(player.aim) * (player.radius + 4),
      y: player.pos.y + Math.sin(player.aim) * (player.radius + 4),
    };
    const far = { x: player.pos.x + Math.cos(player.aim) * reach, y: player.pos.y + Math.sin(player.aim) * reach };
    let nearest = 1;
    for (const wall of this.sim.walls) {
      const t = segmentWallHit(from, far, wall);
      if (t !== null && t < nearest) nearest = t;
    }
    const end = { x: from.x + (far.x - from.x) * nearest, y: from.y + (far.y - from.y) * nearest };

    const { u } = this.layoutNow;
    const a = this.worldToScreen(from.x, from.y);
    const b = this.worldToScreen(end.x, end.y);
    const g = this.tint;
    // Brightest at the gun, fading toward the far end, in three steps.
    for (let n = 0; n < 3; n += 1) {
      const t0 = n / 3;
      const t1 = (n + 1) / 3;
      g.lineStyle(1.6 * u, COLORS.laser, 0.8 - n * 0.22);
      g.lineBetween(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0, a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1);
    }
    g.fillStyle(COLORS.laser, nearest < 1 ? 0.95 : 0.5);
    g.fillCircle(b.x, b.y, (nearest < 1 ? 3 : 2) * u);
  }

  private drawHud(): void {
    const g = this.hud;
    const { player, status, wave } = this.sim;
    const weapon = currentWeapon(this.sim);
    const { u, width, height, insets, buttons } = this.layoutNow;
    g.clear();

    // Health.
    const barX = insets.left + 16 * u;
    const barY = insets.top + 12 * u + 24 * u;
    const barWidth = 170 * u;
    g.fillStyle(0x000000, 0.6);
    g.fillRect(barX, barY, barWidth, 10 * u);
    g.fillStyle(player.health / player.maxHealth > 0.3 ? 0x7ee787 : 0xff6b6b, 1);
    g.fillRect(barX, barY, barWidth * Math.max(0, player.health / player.maxHealth), 10 * u);
    this.healthText.setText(`HP ${Math.ceil(player.health)}`);

    // Weapon and ammo under the health bar, with the reload bar beneath when reloading.
    const ammo = player.ammo[player.weaponIndex];
    const reserve = player.reserve[player.weaponIndex];
    this.weaponText.setText(player.reloadLeft > 0 ? `${weapon.name}  RELOADING` : ammo <= 0 && reserve <= 0 ? `${weapon.name}  NO AMMO` : `${weapon.name}  ${ammo} / ${reserve}`);
    if (player.reloadLeft > 0) {
      const progress = 1 - player.reloadLeft / weapon.reloadDuration;
      const reloadY = insets.top + 54 * u + 18 * u;
      g.fillStyle(0x000000, 0.6);
      g.fillRect(barX, reloadY, barWidth, 5 * u);
      g.fillStyle(0xffe066, 1);
      g.fillRect(barX, reloadY, barWidth * progress, 5 * u);
    }

    // Power-ups running, under the weapon, with the seconds they have left.
    const parts: string[] = [];
    if (this.sim.instaLeft > 0) parts.push(`INSTA-KILL ${Math.ceil(this.sim.instaLeft)}s`);
    if (this.sim.doubleLeft > 0) parts.push(`DOUBLE POINTS ${Math.ceil(this.sim.doubleLeft)}s`);
    if (this.hint.left > 0) parts.push(this.hint.text);
    if (this.showFps) parts.push(`${Math.round(this.game.loop.actualFps)} fps${this.lowQuality ? " low" : ""}`);
    this.statusText.setText(parts.join("  ·  "));
    this.statusText.setColor(this.hint.left > 0 && this.hint.text === "NOT ENOUGH POINTS" ? "#ff7d7d" : this.sim.instaLeft > 0 ? "#ff7d7d" : this.sim.doubleLeft > 0 ? "#ffe066" : "#9fe870");

    // Wave and score, top right.
    const left = wave.queue.length + this.sim.enemies.length;
    const next = left === 0 && wave.breakLeft > 0 ? `ROUND ${wave.number + 1} IN ${Math.ceil(wave.breakLeft)}` : `${left} zombie${left === 1 ? "" : "s"} left`;
    this.objectiveText.setText(`ROUND ${Math.max(1, wave.number)}\n${this.sim.points} pts\n${next}`);

    // The prompt for whatever the use control would do, low and in the middle where a thumb is not.
    this.drawPrompt();

    // Banner: wave starts flash briefly; the end screen says how it went.
    const ended = status === "dead";
    if (this.manualPause) {
      this.bannerText.setText(`PAUSED\n${this.touch ? "Tap" : "Press P or click"} to resume`);
    } else if (ended) {
      this.bannerText.setText(
        `${this.result?.newBest ? "NEW BEST ROUND!\n" : this.result?.newBestScore ? "NEW BEST SCORE!\n" : ""}YOU SURVIVED ${Math.max(0, wave.number - 1)} ROUND${wave.number === 2 ? "" : "S"}\nRound ${wave.number}  ·  ${this.sim.score} pts  ·  ${this.sim.kills} down\n${Math.round(accuracy(this.sim) * 100)}% accuracy\nBest: round ${this.progress.bestWave}  ·  ${this.progress.bestScore} pts\n${this.touch ? "Tap" : "Press R or click"} to try again`,
      );
    } else {
      this.bannerText.setText(this.banner.left > 0 && status === "playing" ? this.banner.text : "");
    }
    this.bannerText.setFontSize(Math.round((ended ? 22 : this.manualPause ? 26 : this.banner.size ?? 28) * u));
    if (ended || this.manualPause) {
      g.fillStyle(0x000000, 0.5);
      g.fillRect(0, 0, width, height);
    }
    this.bannerText.setAlpha(ended || this.manualPause ? 1 : Math.min(1, this.banner.left * 2));
    if (status === "playing" && !this.manualPause) {
      // Two bars in a faint ring, under the wave count.
      const p = this.layoutNow.pauseHome;
      g.lineStyle(1.5 * u, 0xffffff, 0.3);
      g.strokeCircle(p.x, p.y, 13 * u);
      g.fillStyle(0xffffff, 0.55);
      g.fillRect(p.x - 5 * u, p.y - 6 * u, 3.5 * u, 12 * u);
      g.fillRect(p.x + 1.5 * u, p.y - 6 * u, 3.5 * u, 12 * u);
    }

    this.drawVignette(g);
    this.drawPointers(g);

    // Touch controls.
    const playing = status === "playing";
    const showControls = this.touch && playing;
    for (const label of Object.values(this.buttonLabels)) label.setVisible(showControls);
    if (!showControls) return;

    this.drawPad(g, this.layoutNow.moveHome, this.moveStick?.fixed ? this.moveStick : null, "move");
    this.drawPad(g, this.layoutNow.aimHome, this.aimPad?.fixed ? this.aimPad : null, "aim");
    // A thumb that landed off the base gets its own floating pad.
    if (this.moveStick && !this.moveStick.fixed) {
      this.drawPad(g, { x: this.moveStick.originX, y: this.moveStick.originY }, this.moveStick, "move");
    }
    if (this.aimPad && !this.aimPad.fixed) {
      this.drawPad(g, { x: this.aimPad.originX, y: this.aimPad.originY }, this.aimPad, "aim");
    }

    const canSwap = this.sim.player.weaponIds.length > 1;
    this.buttonLabels.swap.setText(weapon.name.toUpperCase()).setVisible(canSwap);
    this.buttonLabels.reload.setVisible(false);
    for (const name of BUTTON_NAMES) {
      if (name === "swap" && !canSwap) continue;
      if (name === "use") continue;
      const at = buttons[name];
      g.lineStyle(1.5 * u, 0xffffff, 0.3);
      g.strokeCircle(at.x, at.y, BUTTON_DRAW_RADIUS * u);
    }
    // The use button is the one that matters at a window or a shop: big, and lit when there is something to do.
    const use = buttons.use;
    const live = this.nearby !== null;
    const held = this.usePointer !== null;
    g.fillStyle(live ? (this.nearby?.affordable ? 0xffd98a : 0xff7d7d) : 0xffffff, held ? 0.55 : live ? 0.28 : 0.06);
    g.fillCircle(use.x, use.y, (BUTTON_DRAW_RADIUS + 6) * u);
    g.lineStyle(2 * u, live ? 0xffd98a : 0xffffff, live ? 0.95 : 0.3);
    g.strokeCircle(use.x, use.y, (BUTTON_DRAW_RADIUS + 6) * u);
    this.buttonLabels.use.setVisible(true).setFontSize(Math.round(10 * u)).setAlpha(live ? 1 : 0.5).setColor(live ? "#ffffff" : "#9aa3af");
    // Reload is an arrow chasing its tail; the weapon button names the gun.
    const r = buttons.reload;
    const arrow = 7 * u;
    g.lineStyle(1.5 * u, 0xffffff, 0.55);
    g.beginPath();
    g.arc(r.x, r.y, arrow, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(220), false);
    g.strokePath();
    const tip = Phaser.Math.DegToRad(220);
    const tx = r.x + Math.cos(tip) * arrow;
    const ty = r.y + Math.sin(tip) * arrow;
    g.fillStyle(0xffffff, 0.55);
    g.fillTriangle(tx - 4 * u, ty - 3 * u, tx + 3 * u, ty - 4 * u, tx + 1 * u, ty + 4 * u);
  }

  /** A red edge that pulses when health is low and flashes when something bites, so a close call is felt without reading the bar. */
  private drawVignette(g: Phaser.GameObjects.Graphics): void {
    const { player, status } = this.sim;
    if (status !== "playing") return;
    const ratio = player.health / player.maxHealth;
    const low = Math.max(0, 1 - ratio / 0.4);
    const bite = player.hurt > 0 ? player.hurt / 0.15 : 0;
    const strength = Math.max(low * (0.6 + 0.25 * Math.sin(this.time.now / 140)), bite * 0.55);
    if (strength < 0.03) return;
    const { u, width, height } = this.layoutNow;
    for (let n = 0; n < 6; n += 1) {
      const t = (8 + n * 12) * u;
      g.fillStyle(0xff2020, strength * 0.1);
      g.fillRect(0, 0, width, t);
      g.fillRect(0, height - t, width, t);
      g.fillRect(0, t, t, height - t * 2);
      g.fillRect(width - t, t, t, height - t * 2);
    }
  }

  /** The words for what the use control would do here, with the price, and red when you cannot afford it. */
  private drawPrompt(): void {
    const near = this.nearby;
    if (!near || this.sim.status !== "playing") {
      this.promptText.setVisible(false);
      return;
    }
    const what =
      near.kind === "repair"
        ? `HOLD ${this.touch ? "USE" : "E"} TO REBUILD`
        : `${this.touch ? "TAP USE" : "PRESS E"} · ${near.label.toUpperCase()}  ${near.cost}`;
    this.promptText.setText(what).setVisible(true).setColor(near.affordable ? "#ffd98a" : "#ff7d7d").setStroke("#000000", Math.round(3 * this.layoutNow.u));
  }

  /** Arrows on the screen edge for the zombies and pickups just out of view. */
  private drawPointers(g: Phaser.GameObjects.Graphics): void {
    if (this.sim.status !== "playing") return;
    const { u, width, height, insets } = this.layoutNow;
    const margin = 22 * u;
    const left = insets.left + margin;
    const right = width - insets.right - margin;
    const top = insets.top + margin;
    const bottom = height - insets.bottom - margin;
    const cx = width / 2;
    const cy = height / 2;

    const point = (world: Point, color: number, alpha: number): void => {
      const at = this.worldToScreen(world.x, world.y);
      if (at.x >= left && at.x <= right && at.y >= top && at.y <= bottom) return;
      const dx = at.x - cx;
      const dy = at.y - cy;
      const scale = Math.min((dx >= 0 ? right - cx : cx - left) / Math.max(1, Math.abs(dx)), (dy >= 0 ? bottom - cy : cy - top) / Math.max(1, Math.abs(dy)));
      const x = cx + dx * scale;
      const y = cy + dy * scale;
      const length = Math.hypot(dx, dy) || 1;
      const ux = dx / length;
      const uy = dy / length;
      g.fillStyle(color, alpha);
      g.fillTriangle(
        x + ux * 9 * u,
        y + uy * 9 * u,
        x - ux * 5 * u - uy * 7 * u,
        y - uy * 5 * u + ux * 7 * u,
        x - ux * 5 * u + uy * 7 * u,
        y - uy * 5 * u - ux * 7 * u,
      );
    };

    for (const { enemy, strength } of this.sensed) point(enemy.pos, POINTER, 0.85 * strength);
    for (const pickup of this.sim.pickups) point(pickup.pos, PICKUP_COLORS[pickup.kind], 0.9);
  }

  /**
   * A pad's base ring and knob, kept faint so the map shows through. Idle, it is a
   * thin ring and a dot; held, it brightens. The aim dot rests toward where the gun points.
   */
  private drawPad(g: Phaser.GameObjects.Graphics, home: Point, pad: Pad | null, kind: "move" | "aim"): void {
    const { u } = this.layoutNow;
    const held = pad !== null;
    const radius = kind === "aim" ? AIM_RADIUS : STICK_RADIUS;
    const rest = kind === "aim" ? { x: Math.cos(this.aimAngle) * 0.5, y: Math.sin(this.aimAngle) * 0.5 } : { x: 0, y: 0 };
    const vector = held ? this.padVector(pad, radius) : rest;
    g.lineStyle(1.5 * u, 0xffffff, held ? 0.4 : 0.16);
    g.strokeCircle(home.x, home.y, radius * u);

    const kx = home.x + vector.x * radius * u;
    const ky = home.y + vector.y * radius * u;
    const tint = kind === "aim" ? COLORS.laser : 0xffffff;
    g.fillStyle(tint, held ? 0.5 : 0.22);
    g.fillCircle(kx, ky, (held ? KNOB_RADIUS : KNOB_RADIUS * 0.45) * u);
    if (held) {
      g.lineStyle(1.5 * u, 0xffffff, 0.6);
      g.strokeCircle(kx, ky, KNOB_RADIUS * u);
    }
  }
}
