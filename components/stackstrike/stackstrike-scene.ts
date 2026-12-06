import * as Phaser from "phaser";
import { TOWN_ARENA } from "@/lib/stackstrike/town";
import { TOWN_PROPS } from "@/lib/stackstrike/town-map";
import { ARENA, BARRELS, BARRICADE, GRENADES, PACK, PERKS, PICKUPS, REVIVE } from "@/lib/stackstrike/content";
import { WORLD_ART } from "@/lib/stackstrike/world-art";
import { BossFx } from "./boss-fx";
import { GunFx } from "./gun-fx";
import { PlayerArms } from "./player-arms";
import { PersonFx } from "./person-fx";
import { StackStrikeAudio } from "./stackstrike-audio";
import type { GuestSession } from "@/lib/stackstrike/net/client";
import type { HostSession } from "@/lib/stackstrike/net/host";
import { blendStates } from "@/lib/stackstrike/net/interpolate";
import { muzzleAt } from "@/lib/stackstrike/people";
import { aimToward, leadPoint, newTrigger, readTrigger, shotFired, targetUnder, updateLock, type Lock, type Target } from "@/lib/stackstrike/aim";
import { Groaner, PLAYER_STRIDE, playerStep, readStrain, StepCounter, StreamGate, cuesFor, drawCues, landingCues, type Cue, type CueContext } from "@/lib/stackstrike/audio";
import { lineOfSight, resolveCircleAgainstWalls } from "@/lib/stackstrike/geometry";
import { earnedMedals, medalById, mergeMedals } from "@/lib/stackstrike/medals";
import { applyRun, loadProgress, recordEscape, saveProgress, type Progress, type RunResult } from "@/lib/stackstrike/progress";
import {
  accuracy,
  boardsAt,
  collectedLogs,
  createState,
  currentWeapon,
  ENEMY_HURT_FLASH,
  enemyDef,
  fuseGuarded,
  interactionFor,
  isDown,
  isDormant,
  NO_INPUT,
  isSleepingGuardian,
  livePlayers,
  nearestPlayer,
  rectCentre,
  roomOpen,
  STEP_SECONDS,
  step,
  type Interaction,
} from "@/lib/stackstrike/sim";
import type { Arena, EnemyState, LoreLog, PickupKind, PlayerInput, PlayerState, ProjectileState, PropArt, Rect, SecretRoom, SimEvent, SimState, Vec } from "@/lib/stackstrike/types";
import { GOLD, HOT, HUD_FONT, HUD_WEIGHT, INK, PLUM, SLIME, drawBadge, drawGlossBar, drawPanel, healthTone } from "./hud-style";
import { holdPose } from "@/lib/stackstrike/hold";
import { bloodSpots, CORPSE_CAP, corpsePose, fallSide, hitSquash, spray } from "@/lib/stackstrike/hitfx";
import { beamReach } from "@/lib/stackstrike/gunfx";
import { blend, stridesCrossed } from "@/lib/stackstrike/personfx";
import { BODY_ORIGIN, FEET, FRAME, frameFor, facingFor, GUN_ART, GUN_SCALE, gunHidden, gunProjection, HEAD_ROWS, holdAt, LOOKS, PEOPLE_SCALE, SHEETS, sheetFor, STRIDE_PER_FRAME, SURVIVOR } from "@/lib/stackstrike/people";
import { stickMove } from "@/lib/stackstrike/stick";
import { sensedEnemies } from "@/lib/stackstrike/vision";
import { isHoundRound } from "@/lib/stackstrike/waves";

/**
 * The Phaser side of StackStrike: reads input, runs lib/stackstrike/sim.ts at
 * a fixed 60 Hz and draws what it says. No game rules in here, and no art yet:
 * everything is drawn with shapes so the feel can be judged before any sprites
 * exist.
 *
 * Built for a phone held sideways, laid out like StackAcres: fixed controls in
 * the bottom corners. Left thumb: a move stick. A touch anywhere but on the stick's
 * circle is the trigger. Touch where you want to shoot and the gun fires from the player toward that
 * spot; hold and slide to keep firing and aiming (an automatic gun sprays, any other fires once
 * per tap). A thumb that lands on a zombie locks on to it. The reload and
 * weapon buttons sit in the bottom right corner and win over a touch that lands on them.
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
 * arrow on the edge.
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
  /** Device pixels per CSS pixel the canvas is drawn at. */
  pixelRatio: () => number;
  /** Safe-area insets in CSS pixels, for notches and rounded corners. */
  insets: () => Insets;
  /** Called once the art and sound have loaded and the first frame is set up. */
  onReady?: () => void;
  /** Set when this screen is one of several in a shared run. */
  net?: NetPlay;
  /** Called once when a shared run ends, so the page can offer a rematch. */
  onRunEnd?: () => void;
}

/** One screen in a party: the host runs the game, a guest draws what the host sends. */
export interface NetPlay {
  /** The room's code, so a rematch can show it again. */
  room: string;
  role: { kind: "host"; host: HostSession } | { kind: "guest"; guest: GuestSession };
  /** Which player in the run this screen plays. */
  localPlayer: number;
  /** Everyone's name, by player number. */
  names: string[];
}

/** The body, gun, arms and name of one player. The one this screen plays and each teammate get one. */
interface Rig {
  sprite: Phaser.GameObjects.Image;
  gun: Phaser.GameObjects.Image;
  arms: PlayerArms;
  head: Phaser.GameObjects.Image;
  tag: Phaser.GameObjects.Text;
  strideAt: Point | null;
  walked: number;
  lastWeapon: number;
  swapAt: number;
}

const COLORS = {
  wood: 0x8a5a2b,
  woodEdge: 0x2e1c0c,
  lock: 0xff3b3b,
  door: 0x4a3a22,
  doorEdge: 0xd9a441,
  hud: "#f4f1e8",
};

const ART = "/stackstrike/art";
/** What a zombie leaves where it falls. A bloater leaks something else. */
const KILL_COLOR: Record<string, number> = { walker: 0x8f1d22, runner: 0x8f1d22, armored: 0x8f1d22, bloater: 0x9fb23a, spitter: 0x6fa83a };
const PICKUP_COLORS: Record<PickupKind, number> = { instakill: 0xff4d4d, nuke: 0xff9f43, double: 0xffe066, maxammo: 0x7ee787, carpenter: 0x63b3ff };
const PICKUP_NAMES: Record<PickupKind, string> = { instakill: "INSTA-KILL", nuke: "KABOOM", double: "DOUBLE POINTS", maxammo: "MAX AMMO", carpenter: "CARPENTER" };
const POINTER = 0xff6b5a;

/** What is drawn in front of what: the ground, then marks lying on it, then everything standing up sorted by how far down the map it is, then effects. */
const DEPTH = { ground: -1000, decals: -900, flat: -500, effects: 100000 };
/** How big a puff of flame is at the nozzle and at the end of its range. */
const FLAME_SCALE = { from: 0.6, to: 2.5 };
/** The four flame pictures flip this many times a second, each puff on its own beat. */
const FLAME_FLICKER = 14;
/** The grass tile and the fence are drawn at twice their pixel size, like the rest of the farm art. */
const GROUND_SCALE = 2;
/** The water picture is drawn at twice its size too. */
const WATER_SCALE = 2;
/** How tall the black strip under the map is: the secret room's. */
const SECRET_VOID = 924;
const FENCE_SCALE = 2;
/** How thick a boarded gap is drawn, across the fence. */
const PLANK_THICKNESS = 32;
/** Pictures taller than this go see-through while someone stands behind them. */
const TALL_PROP = 110;
/** How much closer to the world the camera sits in the Town Square: below 1 shows more of it. */
const TOWN_VIEW = 0.8;
/** Milliseconds to wait before trying the town's pictures again. */
const TOWN_RETRY_MS = 2000;
const ROOF_FADE = 0.4;
/** How wide each picture's shadow is, as a share of the picture. */
const SHADOW_SPREAD: Partial<Record<PropArt, number>> = { barn: 0.95, farmhouse: 0.95, workshop: 0.95, pine: 0.5, tree: 0.6, well: 0.8, bus: 0.95, "tractor-left": 0.95, "tractor-right": 0.95 };
/**
 * Night: a dark blue sheet over the whole screen with a soft hole cut for every light. It is a small canvas
 * drawn every frame and stretched to the screen, since light is soft anyway. How far you see is the player's
 * own light; the rest of the farm is lit by what still works.
 */
const NIGHT = { color: "6, 9, 22", alpha: 0.78, scale: 0.4, playerLight: 380, zombieLight: 54, zombiePeak: 0.7, muzzleLight: 300, warm: "255, 176, 90" };
/** How far the light round something to take or read reaches. */
const GLOW = { machine: 120, note: 80, fuse: 100, window: 110, pickup: 70 };

/** A zombie that has died and is lying where it fell, drawn from the picture it died in. */
interface Corpse {
  image: Phaser.GameObjects.Image;
  age: number;
  side: 1 | -1;
}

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
/** How far the reload and weapon buttons sit above the bottom corner, so they clear the thumb. */
const BUTTON_RISE = 70;
/** A thumb landing within this many stick radii of the move stick's base moves the player. A touch anywhere else fires. */
const PAD_GRAB = 1.5;
/** A thumb this close (CSS pixels) to the player on screen gives no direction, so the gun keeps its aim. */
const AIM_MIN_REACH = 30;
/** A touch this close (CSS pixels) to a zombie's edge counts as on it, since a thumb covers what it shoots at. */
const LOCK_SLACK = 20;
/** A locked thumb that slides this far (CSS pixels) lets go of its zombie. */
const LOCK_BREAK = 28;
/** How much of each step's change a zombie's measured speed takes up, so a shove does not read as a sprint. */
const VELOCITY_BLEND = 0.25;
const BUTTON_RADIUS = 30;
/** The pause button is small to look at and generous to hit. */
const PAUSE_RADIUS = 24;
/** How tall a tappable row on the pause card is, in CSS pixels. */
const PAUSE_ROW = 38;
/** The compass: the map's top edge is north, so a note that says "north" means up the screen. dx, dy point from the middle to the letter. */
const COMPASS_LETTERS = [
  { letter: "N", dx: 0, dy: -1 },
  { letter: "E", dx: 1, dy: 0 },
  { letter: "S", dx: 0, dy: 1 },
  { letter: "W", dx: -1, dy: 0 },
];
/** Buttons are drawn smaller than they are to touch. */
const BUTTON_DRAW_RADIUS = 18;
const MAX_FRAME_SECONDS = 0.1;
const RESTART_LOCKOUT_MS = 700;
/** A guest's own player is drawn ahead of the host's word; it is eased back at this rate a second, and snapped when this far (pixels) apart. */
const PREDICTION_PULL = 3;
const PREDICTION_SNAP = 140;
/** A guessed shot the host never confirmed (a dry gun, a blocked trigger) is forgotten after this long. */
const GUESS_LIFE_MS = 700;
/** Each player's colour: the ring under their feet and their name. */
const TEAM_COLORS = ["#7dff3c", "#ffd34d", "#6ec8ff", "#ff8fd0"];
/** World units the phone view fits top to bottom: a whole room, so everyone in it is on screen. */
const PHONE_VIEW_HEIGHT = 520;
const CAMERA_FOLLOW_RATE = 12;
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

/** A thumb on the move stick. */
interface Pad {
  id: number;
  originX: number;
  originY: number;
  x: number;
  y: number;
}

/** A thumb off the move stick's side of the screen: the trigger. */
interface FireTouch {
  id: number;
  x: number;
  y: number;
  lock: Lock | null;
}

/** A stain on the ground that fades out over `max` seconds. */
interface Splat {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  color: number;
  alpha: number;
}

interface Point {
  x: number;
  y: number;
}

export type ButtonName = "reload" | "swap" | "use" | "melee" | "grenade";
const BUTTON_NAMES: readonly ButtonName[] = ["reload", "swap", "use", "melee", "grenade"];

interface Layout {
  u: number;
  width: number;
  height: number;
  insets: Insets;
  moveHome: Point;
  pauseHome: Point;
  buttons: Record<ButtonName, Point>;
}

export class StackStrikeScene extends Phaser.Scene {
  private sim: SimState;
  private readonly net: NetPlay | null;
  /** Which of the run's players this screen belongs to. */
  private localPlayer = 0;
  private lastStatus: SimState["status"] = "playing";
  /** A guest draws between its last two pictures of the run. `at` is when the newer one came in, in ms. */
  private picture: { older: SimState | null; newer: SimState | null; at: number; gap: number } = { older: null, newer: null, at: 0, gap: 1000 / 15 };
  /** Pictures from the host that have not had their events played yet. */
  private incoming: SimState[] = [];
  private rigs = new Map<number, Rig>();
  /** Where a guest thinks its own player is: it walks at once instead of waiting a round trip, and is eased back to the host's word. */
  private predicted: Point | null = null;
  /** A guest hears and sees its own shots at once. The host's report of each is then skipped: when each guess was made (scene ms), and when the gun can next fire. */
  private guessedShots: number[] = [];
  private nextGuessAt = 0;
  /** The player this screen is playing: its camera, HUD and controls. */
  private get me(): PlayerState {
    return this.sim.players[this.localPlayer];
  }
  private accumulator = 0;
  private diedAt = 0;
  private paused = false;
  /** Paused by the player (button, P, or the tab going to the background). Separate from `paused`, which the page controls for a phone held upright. */
  private manualPause = false;
  /** The flash, smoke, cases, magazines and streaks a gun throws off, and the camera nudge from a shot. */
  private gunFx!: GunFx;
  private touch: boolean;

  private layoutNow: Layout = {
    u: 1,
    width: 0,
    height: 0,
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    moveHome: { x: 0, y: 0 },
    pauseHome: { x: 0, y: 0 },
    buttons: { reload: { x: 0, y: 0 }, swap: { x: 0, y: 0 }, use: { x: 0, y: 0 }, melee: { x: 0, y: 0 }, grenade: { x: 0, y: 0 } },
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
  private roofs: Roof[] = [];
  /** What `buildWorld` drew, so a change of map can take it down. */
  private worldObjects: Phaser.GameObjects.GameObject[] = [];
  /** The map the world was drawn for. */
  private builtArena: Arena | null = null;
  private boardGfx = new Map<string, Phaser.GameObjects.Graphics>();
  private gateGfx = new Map<string, Phaser.GameObjects.Graphics>();
  /** Pictures that belong to a gate and go when it opens: the rockfall, the plant's steel gate. */
  private doorProps = new Map<string, Phaser.GameObjects.Image[]>();
  /** Pictures that only show once a gate is open: the mended bridge. */
  private openedProps = new Map<string, Phaser.GameObjects.Image[]>();
  /** The moving water under the ground: the water, a layer of ripples over it, and how far each slides every second. */
  private waters: { base: Phaser.GameObjects.TileSprite; ripples: Phaser.GameObjects.TileSprite; flow: Vec }[] = [];
  private barrelGfx = new Map<number, Phaser.GameObjects.Graphics>();
  private buyBoards = new Map<string, Phaser.GameObjects.Graphics>();
  private buyGuns = new Map<string, Phaser.GameObjects.Image>();

  private audio!: StackStrikeAudio;
  private muted = false;
  private playerSteps = new StepCounter(PLAYER_STRIDE);
  private groaner = new Groaner();
  /** Lets one sound through per beat for the guns that fire in a stream. */
  private streamGate = new StreamGate();
  /** One picture for every puff of flame in the air, reused each frame. */
  private flameImages: Phaser.GameObjects.Image[] = [];
  /** Seconds until the next spark leaves the fire. */
  private sparkWait = 0;
  private lastPlayerPos: Point | null = null;
  private lastWeapon = 0;
  /** The names of the last sounds played, for tests. */
  private heard: string[] = [];
  private enemySprites = new Map<number, EnemySprite>();
  private corpses: Corpse[] = [];
  private bossFx!: BossFx;
  private personFx!: PersonFx;
  /** The warm light of the end of the day, multiplied over the screen, and the dark edges. */
  private dark!: Phaser.GameObjects.Image;
  private night!: Phaser.Textures.CanvasTexture;
  private vignette!: Phaser.GameObjects.Image;
  private hud!: Phaser.GameObjects.Graphics;
  private healthText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  /** Rounds in the magazine, big, with what is left in reserve beside it. */
  private ammoText!: Phaser.GameObjects.Text;
  private reserveText!: Phaser.GameObjects.Text;
  private hudGun!: Phaser.GameObjects.Image;
  /** The gun in hand, drawn on the swap button in place of a word. */
  private swapIcon!: Phaser.GameObjects.Image;
  /** The round card, top right: the round in a badge, the points and the zombies still to come. */
  private roundText!: Phaser.GameObjects.Text;
  private pointsText!: Phaser.GameObjects.Text;
  private leftText!: Phaser.GameObjects.Text;
  private leftIcon!: Phaser.GameObjects.Image;
  /** The boss's name, over its health bar at the top of the screen. */
  private bossText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  /** The note being read, shown in a panel near the top for a few seconds. */
  private logText!: Phaser.GameObjects.Text;
  private reading: { title: string; text: string; left: number } = { title: "", text: "", left: 0 };
  /** Where the open note sits on screen, so a tap on it can close it. Null while none is showing. */
  private noteBox: Phaser.Geom.Rectangle | null = null;
  /** The pause card: the plain card, the list of notes found so far, or one note in full. */
  private pauseView: "menu" | "list" | "note" = "menu";
  private pauseNoteId = "";
  /** What can be tapped on the pause card right now, rebuilt every time it is drawn. */
  private pauseButtons: { id: string; rect: Phaser.Geom.Rectangle }[] = [];
  private pauseLabels: Phaser.GameObjects.Text[] = [];
  /** N, E, S and W of the small compass under the pause button. */
  private compassLabels: Phaser.GameObjects.Text[] = [];
  /** The generator's sign: dead until the fuses are in hand, red and pulsing during the lockdown. */
  private generatorBoard: Phaser.GameObjects.Graphics | null = null;
  /** Prices hung over the wall guns and the door. */
  private priceTags: { text: Phaser.GameObjects.Text; id: string }[] = [];
  /** The portal in the lair, the one back in the secret room, and the gun the mystery box is showing. */
  private portalIn?: Phaser.GameObjects.Image;
  private portalBack?: Phaser.GameObjects.Image;
  private portalGlow: Phaser.GameObjects.Image[] = [];
  private boxGun?: Phaser.GameObjects.Image;
  /** The thumb on the use button, if there is one. */
  private usePointer: number | null = null;
  /** A tap on the use button that was over before the next step ran. */
  private useQueued = false;
  private bannerText!: Phaser.GameObjects.Text;
  /** The lines under a banner's title on the pause and end cards. */
  private bannerBody!: Phaser.GameObjects.Text;
  private buttonLabels!: Record<ButtonName, Phaser.GameObjects.Text>;

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private reloadQueued = false;
  /** A knife press that was over before the next step ran. */
  private meleeQueued = false;
  private grenadeQueued = false;
  private selectQueued: number | null = null;
  /** What the use control would do right now, worked out once a frame. */
  private nearby: Interaction | null = null;
  private moveStick: Pad | null = null;
  private fireTouch: FireTouch | null = null;
  /** A tap on the screen that was over before the next step ran. */
  private fireTapped = false;
  private trigger = newTrigger();
  /** Where the gun points. Stays where the thumb left it. */
  private aimAngle = 0;
  /** How fast each zombie is moving, measured between steps, so a shot can lead it. */
  private motion = new Map<number, { x: number; y: number; vx: number; vy: number }>();
  private hint = { text: "", left: 0 };
  /** `?fps` in the address shows the frame rate, for checking a real phone. */
  private showFps = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("fps");

  private particles: Particle[] = [];
  /** Small crosses where a shot landed: white for a hit, gold for a precision hit, red and bigger for a kill. */
  private hitMarks: { x: number; y: number; life: number; max: number; color: number; size: number }[] = [];
  /** Stains left where zombies fell and barrels went off. They fade. */
  private splats: Splat[] = [];
  /** Drops from bullets that land. Kept apart so a spray of fire cannot push the pools left by kills off the ground. */
  private drops: Splat[] = [];
  /** A few text objects reused for the "+100" that floats up from a kill. */
  private popups: { text: Phaser.GameObjects.Text; x: number; y: number; life: number }[] = [];
  /** Who can be made out this frame, worked out once and shared by everything that draws zombies. */
  private sensed: { enemy: EnemyState; strength: number }[] = [];
  /** Set when frames have been slow for a while: the scene then draws cheaper (fewer particles) for the rest of the session. */
  private lowQuality = false;
  private nightFrame = 0;
  private nightStale = true;
  private slowFor = 0;
  private banner: { text: string; left: number; size?: number } = { text: "", left: 0 };
  private progress: Progress;
  /** What the run that just ended earned. Null while playing. */
  private result: RunResult | null = null;
  /** Medals already known (kept from earlier runs or toasted this run), and the names earned this run for the end card. */
  private medalsSeen = new Set<string>();
  private runMedals: string[] = [];
  private medalClock = 0;

  constructor(private readonly options: SceneOptions) {
    super("stackstrike");
    this.touch = options.touch;
    this.progress = loadProgress();
    this.net = options.net ?? null;
    if (this.net) {
      this.localPlayer = this.net.localPlayer;
      const first = this.net.role.kind === "host" ? this.net.role.host.state : this.net.role.guest.state;
      if (!first) throw new Error("A party screen needs a run to draw");
      this.sim = first;
      this.picture = { older: null, newer: first, at: performance.now(), gap: 1000 / 15 };
    } else {
      this.sim = this.newRun();
    }
    this.lastStatus = this.sim.status;
  }

  /** The town's pictures are being fetched. */
  private townLoading = false;
  /** The bus has arrived but the town's pictures have not, so the world is held still. */
  private townWait = false;
  /** When to try the town's pictures again after a failed download. */
  private townRetryAt = 0;

  /** A fresh run: a pistol, no points and every window boarded. */
  private newRun(): SimState {
    const seed = (Math.random() * 2 ** 31) >>> 0;
    return createState(seed, "vanguard", ARENA);
  }

  private get townLoaded(): boolean {
    return this.textures.exists("town-ground") && this.textures.exists("town-props");
  }

  /** Fetches the town's ground and props. They are only needed after the bus, so they are not part of the first load. */
  private prefetchTown(): void {
    if (this.townLoaded || this.townLoading || this.time.now < this.townRetryAt) return;
    this.townLoading = true;
    this.load.image("town-ground", `${ART}/world/town-ground.webp`);
    this.load.atlas("town-props", `${ART}/world/town-props.png`, `${ART}/world/town-props.json`);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      this.townLoading = false;
      // A file that fails to download still ends the load, so check that both arrived.
      if (!this.townLoaded) this.townRetryAt = this.time.now + TOWN_RETRY_MS;
    });
    this.load.start();
  }

  /**
   * Keeps the drawn world on the map the run is on. The bus changes the map in the sim; this follows, once the
   * town's pictures are in. Until then a solo run is held still, with a banner, and a failed download is retried.
   */
  private syncWorld(): void {
    const arena = this.sim.arena;
    if (arena === this.builtArena) {
      this.townWait = false;
      return;
    }
    if (arena === TOWN_ARENA && !this.townLoaded) {
      this.townWait = true;
      this.banner = { text: "THE BUS IS ON ITS WAY", left: 1, size: 28 };
      this.prefetchTown();
      return;
    }
    this.townWait = false;
    this.rebuildWorld();
  }

  /** Takes down everything the old map drew, draws the new one, and clears what was lying about on the old ground. */
  private rebuildWorld(): void {
    for (const object of this.worldObjects) object.destroy();
    this.worldObjects = [];
    for (const tag of this.priceTags) tag.text.destroy();
    this.priceTags = [];
    this.roofs = [];
    this.waters = [];
    for (const map of [this.boardGfx, this.gateGfx, this.doorProps, this.openedProps, this.buyBoards, this.buyGuns] as Map<string, unknown>[]) map.clear();
    this.generatorBoard = null;
    this.portalIn = undefined;
    this.portalBack = undefined;
    this.portalGlow = [];
    this.boxGun = undefined;
    this.buildWorld();
    // Back on the farm the town's pictures are only taking up memory.
    if (this.sim.arena !== TOWN_ARENA) for (const key of ["town-ground", "town-props"]) this.textures.remove(key);
    for (const sprite of this.enemySprites.values()) sprite.body.destroy();
    this.enemySprites.clear();
    for (const corpse of this.corpses) corpse.image.destroy();
    this.corpses = [];
    for (const g of this.barrelGfx.values()) g.destroy();
    this.barrelGfx.clear();
    this.particles = [];
    this.splats = [];
    this.drops = [];
    this.gunFx.clear();
    this.bossFx.clear();
    this.personFx.clear();
    for (const rig of this.rigs.values()) rig.strideAt = null;
    this.lastPlayerPos = null;
    this.onResize();
    this.cam = { x: this.me.pos.x, y: this.me.pos.y };
    if (this.sim.arena === TOWN_ARENA) {
      this.cameras.main.fadeIn(900, 0, 0, 0);
      this.banner = { text: "THE TOWN SQUARE", left: 3, size: 30 };
    }
  }

  preload(): void {
    for (const name of SHEETS) this.load.spritesheet(`sheet-${name}`, `${ART}/people/${name}.png`, { frameWidth: FRAME, frameHeight: FRAME });
    for (const id of Object.keys(GUN_ART)) this.load.image(`gun-${id}`, `${ART}/gun-${id}.png`);
    for (const piece of ["upper", "fore", "fist"]) this.load.image(`arm-${piece}`, `${ART}/arm-${piece}.png`);
    this.load.image("face", "/stackstrike/card.png");
    for (const size of ["small", "mid", "big"]) for (const frame of [0, 1]) this.load.image(`flash-${size}-${frame}`, `${ART}/flash-${size}-${frame}.png`);
    for (let frame = 0; frame < 4; frame += 1) this.load.image(`flame-${frame}`, `${ART}/flame-${frame}.png`);
    for (const art of WORLD_ART) this.load.image(`world-${art}`, `${ART}/world/${art}.png`);
    for (const name of ["grass", "fence", "post", "fence-rail", "mud-0", "mud-1", "mud-2", "water", "water-glint"]) this.load.image(`world-${name}`, `${ART}/world/${name}.png`);
    // The painted ground, half size: it is drawn at twice that, like the rest of the farm art.
    this.load.image("world-ground", `${ART}/world/ground.webp`);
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
      if (key.startsWith("sheet-") || key.startsWith("gun-") || key.startsWith("arm-") || key.startsWith("flash-") || key.startsWith("flame-") || key.startsWith("world-")) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }

    this.world = this.add.graphics().setDepth(DEPTH.flat);
    this.shadowGfx = this.add.graphics().setDepth(DEPTH.decals + 2);
    this.fx = this.add.graphics().setDepth(DEPTH.effects);
    this.worldLayer.add([this.world, this.shadowGfx, this.fx]);
    this.buildWorld();
    const flash = this.add.image(0, 0, "flash-small-0");
    this.worldLayer.add(flash);
    this.gunFx = new GunFx(this, flash, (speed, kind) => {
      if (this.sim.status === "playing") this.playCues(landingCues(Math.random, speed, kind));
    }, {
      lowQuality: () => this.lowQuality,
      reducedMotion: () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
      holder: () => ({ pos: this.me.pos, aim: this.me.aim, weaponId: currentWeapon(this.me).id, reloading: this.me.reloadLeft > 0, reloadDuration: currentWeapon(this.me).reloadDuration }),
    });
    const fxOptions = {
      lowQuality: () => this.lowQuality,
      reducedMotion: () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
      emit: (x: number, y: number, vx: number, vy: number, life: number, color: number, size: number) => this.addParticle({ x, y, vx, vy, life, max: life, color, size }),
    };
    this.bossFx = new BossFx(fxOptions);
    this.personFx = new PersonFx(fxOptions);

    this.night = this.textures.createCanvas("night", 64, 64) as Phaser.Textures.CanvasTexture;
    this.dark = this.add.image(0, 0, "night").setOrigin(0, 0);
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
    this.hud = this.add.graphics();
    const text = (): Phaser.GameObjects.Text =>
      this.add.text(0, 0, "", { fontFamily: HUD_FONT, fontStyle: HUD_WEIGHT, color: COLORS.hud, stroke: INK.stroke, strokeThickness: 4 });
    this.healthText = text().setOrigin(0, 0.5);
    this.statusText = text().setOrigin(0, 0.5);
    this.ammoText = text().setOrigin(0, 1);
    this.reserveText = text().setOrigin(0, 1).setColor(INK.muted);
    this.hudGun = this.add.image(0, 0, "gun-pistol");
    this.swapIcon = this.add.image(0, 0, "gun-pistol").setVisible(false);
    this.roundText = text().setOrigin(0.5).setColor(INK.slimeDark).setStroke(INK.slimeDark, 0);
    this.pointsText = text().setOrigin(0, 0.5).setColor(INK.gold);
    this.leftText = text().setOrigin(0, 0.5);
    this.leftIcon = this.add.image(0, 0, "face");
    this.textures.get("face").setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.bossText = text().setOrigin(0.5, 0).setAlign("center").setVisible(false);
    this.bannerText = text().setOrigin(0.5).setAlign("center");
    this.bannerBody = text().setOrigin(0.5, 0).setAlign("center").setVisible(false);
    this.promptText = text().setOrigin(0.5, 1).setAlign("center");
    this.logText = text().setOrigin(0.5, 0).setAlign("left").setVisible(false);
    for (const letter of COMPASS_LETTERS) this.compassLabels.push(text().setOrigin(0.5).setText(letter.letter).setVisible(false));
    for (let n = 0; n < 8; n += 1) this.pauseLabels.push(text().setOrigin(0.5).setVisible(false));
    for (let n = 0; n < 10; n += 1) this.popups.push({ text: text().setOrigin(0.5).setVisible(false), x: 0, y: 0, life: 0 });
    this.buttonLabels = {
      reload: text().setOrigin(0.5).setText(""),
      swap: text().setOrigin(0.5),
      use: text().setOrigin(0.5).setText("USE"),
      melee: text().setOrigin(0.5).setText("KNIFE"),
      grenade: text().setOrigin(0.5).setText(""),
    };
    this.hudLayer.add([
      this.dark,
      this.vignette,
      this.hud,
      this.healthText,
      this.statusText,
      this.ammoText,
      this.reserveText,
      this.hudGun,
      this.swapIcon,
      this.roundText,
      this.pointsText,
      this.leftText,
      this.leftIcon,
      this.bossText,
      this.bannerText,
      this.bannerBody,
      this.promptText,
      this.logText,
      ...this.pauseLabels,
      ...this.compassLabels,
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
    this.lastWeapon = this.me.weaponIndex;
    this.joinParty();

    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __stackstrike?: unknown }).__stackstrike = {
        scene: this,
        state: () => this.sim,
        heard: () => [...this.heard],
        interaction: () => this.nearby,
      };
    }
    this.options.onReady?.();
  }

  /** On a player's very first run, the quiet before wave 1 says how the controls work. */
  private showFirstRunHint(): void {
    if (this.progress.runs > 0) return;
    this.banner = {
      text: this.touch ? "THUMB ON THE STICK MOVES · TOUCH ANYWHERE ELSE TO SHOOT THERE\nHOLD USE AT A WINDOW TO REBUILD IT" : "WASD MOVES · MOUSE AIMS · CLICK FIRES\nHOLD E AT A WINDOW TO REBUILD IT",
      left: 3,
      size: 12,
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
      this.fireTouch = null;
      // The run goes on for the others: nobody should keep walking or shooting while this screen is paused.
      const role = this.net?.role;
      if (role?.kind === "host") role.host.setLocalInput(NO_INPUT);
      else if (role?.kind === "guest") role.guest.setInput(NO_INPUT);
    }
  }

  /** A small fixed compass under the pause button, so a note that points south can be followed without a map. North is the top of the screen. */
  private drawCompass(g: Phaser.GameObjects.Graphics): void {
    const { u, pauseHome } = this.layoutNow;
    const cx = pauseHome.x;
    const cy = pauseHome.y + 50 * u;
    const plate = 19 * u;
    g.fillStyle(PLUM.panel, 0.62);
    g.fillCircle(cx, cy, plate);
    g.lineStyle(1.2 * u, SLIME.glow, 0.45);
    g.strokeCircle(cx, cy, plate);
    // A tick on north, so the eye finds it first.
    g.fillStyle(HOT.mid, 0.95);
    g.fillTriangle(cx, cy - plate - 1 * u, cx - 3 * u, cy - plate + 4 * u, cx + 3 * u, cy - plate + 4 * u);
    COMPASS_LETTERS.forEach((entry, index) => {
      this.compassLabels[index]
        .setFontSize(Math.round(9 * u))
        .setColor(entry.letter === "N" ? INK.hot : INK.pale)
        .setStroke(INK.stroke, Math.round(2 * u))
        .setPosition(cx + entry.dx * 11 * u, cy + entry.dy * 11 * u)
        .setVisible(true);
    });
  }

  /** One tappable pill on the pause card. `slot` picks which of the spare labels carries its words. */
  private pauseButton(g: Phaser.GameObjects.Graphics, slot: number, id: string, label: string, x: number, y: number, w: number, h: number): void {
    const { u } = this.layoutNow;
    g.fillStyle(SLIME.deep, 0.95);
    g.fillRoundedRect(x, y, w, h, h / 2);
    g.lineStyle(1.5 * u, SLIME.glow, 0.8);
    g.strokeRoundedRect(x, y, w, h, h / 2);
    this.pauseLabels[slot]
      .setText(label)
      .setFontSize(Math.round(14 * u))
      .setColor(INK.pale)
      .setStroke(INK.stroke, Math.round(3 * u))
      .setPosition(x + w / 2, y + h / 2)
      .setVisible(true);
    this.pauseButtons.push({ id, rect: new Phaser.Geom.Rectangle(x, y, w, h) });
  }

  /** The pause card's notes: the list of what has been found, or one note in full, each with a way back. */
  private drawPauseNotes(g: Phaser.GameObjects.Graphics, found: LoreLog[], open: LoreLog | undefined): void {
    const { u, width, height } = this.layoutNow;
    const tb = this.bannerText.getBounds();
    const row = PAUSE_ROW * u;
    const gap = 6 * u;
    this.bannerBody.setVisible(false);
    if (open) {
      this.logText.setText(open.text).setVisible(true).setAlpha(1);
      const lb = this.logText.getBounds();
      const total = tb.height + 12 * u + lb.height + 16 * u + row;
      const top = height / 2 - total / 2;
      this.bannerText.setOrigin(0.5, 0).setPosition(width / 2, top);
      this.logText.setPosition(width / 2, top + tb.height + 12 * u);
      const w = Math.max(lb.width, tb.width) + 56 * u;
      drawPanel(g, width / 2 - w / 2, top - 20 * u, w, total + 40 * u, 18 * u, u, SLIME.glow, 0.94);
      this.pauseButton(g, 0, "back", "BACK", width / 2 - 70 * u, top + total - row, 140 * u, row);
      return;
    }
    const shown = found.slice(0, this.pauseLabels.length - 1);
    const w = Math.min(width * 0.8, 380 * u);
    const total = tb.height + 12 * u + shown.length * (row + gap) + row;
    const top = height / 2 - total / 2;
    this.bannerText.setOrigin(0.5, 0).setPosition(width / 2, top);
    drawPanel(g, width / 2 - w / 2, top - 20 * u, w, total + 40 * u, 18 * u, u, SLIME.glow, 0.94);
    shown.forEach((entry, index) => {
      this.pauseButton(g, index, `note:${entry.id}`, `${index + 1}. ${entry.title}`, width / 2 - w / 2 + 24 * u, top + tb.height + 12 * u + index * (row + gap), w - 48 * u, row);
    });
    this.pauseButton(g, shown.length, "back", "BACK", width / 2 - 70 * u, top + total - row, 140 * u, row);
  }

  /** A tap on the pause card. Frames are stopped while it is up, so the card is drawn again by hand. */
  private pausePress(id: string): void {
    if (id === "notes") this.pauseView = "list";
    else if (id === "back") this.pauseView = this.pauseView === "note" ? "list" : "menu";
    else if (id.startsWith("note:")) {
      this.pauseView = "note";
      this.pauseNoteId = id.slice(5);
    }
    this.drawHud();
  }

  /** Pauses or resumes from inside the game. Draws the paused screen once, since frames stop while it is up. */
  private setManualPause(on: boolean): void {
    // The world cannot be stopped for one person while others are in it.
    if (this.net && on) return;
    if (this.manualPause === on) return;
    this.manualPause = on;
    this.audio?.setPaused(on || this.paused);
    this.accumulator = 0;
    this.pauseView = "menu";
    if (on) {
      // A note on screen is in the pause notes now, so it does not sit twice.
      this.reading.left = 0;
      this.moveStick = null;
      this.fireTouch = null;
      this.trigger = newTrigger();
      this.drawHud();
    }
  }

  /** Where a button sits, in CSS pixels. For tests. */
  buttonCentre(name: ButtonName): Point {
    const { buttons, u } = this.layoutNow;
    return { x: buttons[name].x / u, y: buttons[name].y / u };
  }

  /** Where the move stick's fixed base sits, in CSS pixels. For tests. */
  moveStickCentre(): Point {
    const { moveHome, u } = this.layoutNow;
    return { x: moveHome.x / u, y: moveHome.y / u };
  }

  /** Where the player is on screen, in CSS pixels. A touch aims from here. For tests. */
  playerScreenCentre(): Point {
    const at = this.worldToScreen(this.me.pos.x, this.me.pos.y);
    return { x: at.x / this.layoutNow.u, y: at.y / this.layoutNow.u };
  }

  update(_time: number, deltaMs: number): void {
    if (this.paused || this.manualPause) return;
    const frame = Math.min(deltaMs / 1000, MAX_FRAME_SECONDS);
    // Frames slower than about 30 fps for two seconds' worth: draw cheaper.
    this.slowFor = deltaMs > 34 ? this.slowFor + frame : Math.max(0, this.slowFor - frame * 2);
    if (this.slowFor > 2) this.lowQuality = true;
    this.accumulator += frame;
    for (const { base, ripples, flow } of this.waters) {
      // A tile position counts in the picture's own pixels, which are drawn WATER_SCALE times as big.
      base.tilePositionX += (flow.x * frame) / WATER_SCALE;
      base.tilePositionY += (flow.y * frame) / WATER_SCALE;
      ripples.tilePositionX += (flow.x * 1.7 * frame + 5 * frame) / WATER_SCALE;
      ripples.tilePositionY += (flow.y * 1.7 * frame) / WATER_SCALE;
    }
    this.syncWorld();
    if (this.net) {
      this.accumulator = 0;
      this.playParty(frame);
    } else {
      while (this.accumulator >= STEP_SECONDS) {
        this.accumulator -= STEP_SECONDS;
        // The bus has come but the town's pictures have not: a solo run waits for them. A shared run goes on, since the others are playing.
        if (this.townWait) continue;
        step(this.sim, [this.takeInput()]);
        this.stepDone(this.sim.events, STEP_SECONDS);
      }
    }

    this.checkMedals();
    this.updateAudio(frame);
    if (this.hint.left > 0) this.hint.left -= frame;
    this.updateParticles(frame);
    this.updateCorpses(frame);
    this.bossFx.update(frame, this.sim.enemies, enemyDef);
    this.personFx.update(frame, this.sim.enemies);
    this.gunFx.update(frame);
    this.updateCamera(frame);
    this.sensed = sensedEnemies(this.me.pos, this.sim.enemies.filter((enemy) => !isSleepingGuardian(enemy)));
    this.nearby = this.sim.status === "playing" ? interactionFor(this.sim, this.me) : null;
    this.updatePopups(frame);
    this.updateRoofs(frame);
    this.drawBarricades();
    this.updateSecret();
    this.syncBarrels();
    this.drawWorld();
    this.syncPeople();
    // The night sheet is soft and low resolution, so it is redrawn every other frame; a resize clears it, so that redraws at once.
    this.nightFrame += 1;
    if (this.nightFrame % 2 === 0 || this.nightStale) {
      this.drawNight();
      this.nightStale = false;
    }
    if (this.sim.players.length > 1 && this.sim.status === "playing" && isDown(this.me)) {
      this.banner = { text: this.me.out ? "YOU BLED OUT\nBACK NEXT ROUND" : `YOU'RE DOWN\nBLEEDING OUT IN ${Math.ceil(this.me.bleedLeft)}`, left: 0.2, size: 22 };
    }
    this.drawHud();
    if (this.banner.left > 0) this.banner.left -= frame;
    if (this.reading.left > 0) this.reading.left -= frame;
  }

  /** What the person is doing this frame. The one-press buttons are used up by reading them. */
  private takeInput(): PlayerInput {
    const input = this.readInput();
    this.reloadQueued = false;
    this.meleeQueued = false;
    this.grenadeQueued = false;
    this.useQueued = false;
    this.selectQueued = null;
    return input;
  }

  /** After a step, or after a picture from the host: the sights and sounds of what happened, and the end of the run. */
  private stepDone(events: readonly SimEvent[], dt: number): void {
    this.trackMotion(dt);
    const now = this.time.now;
    this.guessedShots = this.guessedShots.filter((at) => now - at < GUESS_LIFE_MS);
    // Nobody is looking at a hidden tab: there is nothing to show or play, only the run to keep going.
    for (const event of document.hidden ? [] : events) {
      if (event.type === "shot" && event.player === this.localPlayer) {
        // Already shown when the trigger went down; the host is only confirming it.
        if (this.net?.role.kind === "guest" && this.guessedShots.length > 0) {
          this.guessedShots.shift();
          continue;
        }
        shotFired(this.trigger);
      }
      this.react(event);
      this.hear(this.cueContext(this.playerOf(event)), event);
    }
    if (this.lastStatus === "playing" && this.sim.status !== "playing") {
      this.diedAt = this.time.now;
      this.result = applyRun(this.progress, this.sim);
      this.progress = this.result.progress;
      saveProgress(this.progress);
      if (this.net) this.options.onRunEnd?.();
    }
    this.lastStatus = this.sim.status;
  }

  /** The player an event is about, or this screen's own when it is not about anyone. */
  private playerOf(event: SimEvent): PlayerState {
    const who = "player" in event ? event.player : "by" in event ? event.by : undefined;
    return (typeof who === "number" ? this.sim.players[who] : undefined) ?? this.me;
  }

  private nameOf(id: number): string {
    return (this.net?.names[id] ?? `Player ${id + 1}`).toUpperCase();
  }

  /** Runs `undo` when the scene is shut down or the whole game is destroyed, whichever comes, and only once. */
  private whenGone(undo: () => void): void {
    let done = false;
    const once = () => {
      if (done) return;
      done = true;
      undo();
    };
    this.events.once("shutdown", once);
    this.events.once("destroy", once);
  }

  /** Listens to the host (a guest) or to every step the host takes (the host). */
  private joinParty(): void {
    const net = this.net;
    if (!net) return;
    this.keepAwake();
    if (net.role.kind === "host") {
      const host = net.role.host;
      const off = host.onStep(() => this.stepDone(this.sim.events, STEP_SECONDS));
      this.whenGone(off);
      this.keepRunning(host);
      return;
    }
    const off = net.role.guest.onState((state) => {
      const now = performance.now();
      this.picture = { older: this.picture.newer, newer: state, at: now, gap: Math.max(30, Math.min(250, now - this.picture.at)) };
      this.incoming.push(state);
      if (this.incoming.length > 8) this.incoming.shift();
    });
    this.whenGone(off);
  }

  /**
   * A browser slows a hidden tab to a crawl, and the host's tab is where the game runs. A timer in a worker is
   * not slowed, so it keeps the run going while the host looks at another tab. The frame loop and the timer both
   * report the time, and each covers only what the other has not.
   */
  private keepRunning(host: HostSession): void {
    let worker: Worker | null = null;
    let url: string | null = null;
    try {
      url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 33);"], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onmessage = () => host.tickTo(performance.now());
    } catch {
      // No workers (or the page forbids them): the run then only moves while this tab is showing.
    }
    // Nobody is at the controls of a tab that is hidden: let go of whatever was held.
    const onHidden = () => {
      if (document.hidden) host.setLocalInput(NO_INPUT);
    };
    document.addEventListener("visibilitychange", onHidden);
    this.whenGone(() => {
      document.removeEventListener("visibilitychange", onHidden);
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
    });
  }

  /** Keeps a phone's screen from going to sleep in the middle of a run. */
  private keepAwake(): void {
    type Lock = { release: () => Promise<void> };
    const wake = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<Lock> } }).wakeLock;
    if (!wake) return;
    let lock: Lock | null = null;
    const ask = () => {
      if (document.hidden) return;
      void wake.request("screen").then((got) => (lock = got), () => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    this.whenGone(() => {
      document.removeEventListener("visibilitychange", ask);
      void (lock as Lock | null)?.release().catch(() => {});
    });
  }

  /** One frame of a shared run: send what this person is doing, then show what the host says happened. */
  private playParty(frame: number): void {
    const net = this.net;
    if (!net) return;
    if (net.role.kind === "host") {
      net.role.host.setLocalInput(this.takeInput());
      net.role.host.tickTo(performance.now());
      return;
    }
    const guest = net.role.guest;
    const input = this.takeInput();
    guest.setInput(input);
    guest.tick();
    const { older, newer, at, gap } = this.picture;
    // Pictures come in a few at a time: play what happened in each, in order, against the picture it came with.
    const waiting = this.incoming.splice(0);
    for (const state of waiting) {
      this.sim = state;
      this.stepDone(state.events, gap / 1000);
    }
    if (!newer) return;
    this.sim = blendStates(older ?? newer, newer, (performance.now() - at) / gap);
    this.predictSelf(input, frame, newer);
    this.guessShot(input);
  }

  /** When the trigger goes down on a gun that can fire, the flash and the sound come now, not a round trip later. */
  private guessShot(input: PlayerInput): void {
    const me = this.me;
    const now = this.time.now;
    if (!input.fire || this.sim.status !== "playing" || isDown(me) || me.reloadLeft > 0 || me.ammo[me.weaponIndex] <= 0 || now < this.nextGuessAt) return;
    const weapon = currentWeapon(me);
    this.nextGuessAt = now + 1000 / weapon.fireRate;
    this.guessedShots.push(now);
    shotFired(this.trigger);
    const event: SimEvent = { type: "shot", from: "player", player: this.localPlayer, pos: muzzleAt(me.pos, me.aim, weapon.id) };
    this.react(event);
    this.hear(this.cueContext(me), event);
  }

  /** Moves this guest's own player by its own input now, and pulls it toward where the host says it is. */
  private predictSelf(input: PlayerInput, frame: number, host: SimState): void {
    const me = this.sim.players[this.localPlayer];
    const said = host.players[this.localPlayer];
    if (!me || !said || isDown(said) || this.sim.status !== "playing") {
      this.predicted = null;
      return;
    }
    // After a portal, a respawn or a long stall the host's word wins outright.
    if (!this.predicted || Math.hypot(said.pos.x - this.predicted.x, said.pos.y - this.predicted.y) > PREDICTION_SNAP) this.predicted = { x: said.pos.x, y: said.pos.y };
    let mx = input.move.x;
    let my = input.move.y;
    const length = Math.hypot(mx, my);
    if (length > 1) {
      mx /= length;
      my /= length;
    }
    this.predicted.x += mx * me.moveSpeed * frame;
    this.predicted.y += my * me.moveSpeed * frame;
    resolveCircleAgainstWalls(this.predicted, me.radius, this.sim.walls);
    const pull = Math.min(1, PREDICTION_PULL * frame);
    this.predicted.x += (said.pos.x - this.predicted.x) * pull;
    this.predicted.y += (said.pos.y - this.predicted.y) * pull;
    me.pos = { x: this.predicted.x, y: this.predicted.y };
    me.aim = input.aim;
    me.moving = length > 0.1;
  }

  /* ----------------------------------------------------------------- sound */

  private cueContext(owner: PlayerState = this.me): CueContext {
    const listener = this.me;
    const held = currentWeapon(owner);
    return {
      weaponId: held.id,
      shot: held.tier > 0 || held.special ? { rate: held.look.shotRate, volume: held.look.shotVolume } : undefined,
      ammo: { left: owner.ammo[owner.weaponIndex], size: held.magazineSize },
      listener: listener.pos,
      blocked: (point) => !lineOfSight(listener.pos, point, this.sim.walls),
      roll: Math.random,
    };
  }

  private hear(ctx: CueContext, event: SimEvent): void {
    if (event.type === "shot" && !this.streamGate.allows(ctx.weaponId, this.time.now / 1000)) return;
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
    const { enemies, status } = this.sim;
    const player = this.me;
    const playing = status === "playing";
    const ctx = this.cueContext();

    const moved = this.lastPlayerPos ? Math.hypot(player.pos.x - this.lastPlayerPos.x, player.pos.y - this.lastPlayerPos.y) : 0;
    this.lastPlayerPos = { x: player.pos.x, y: player.pos.y };
    if (playing && player.moving && this.playerSteps.advance(moved) > 0) this.playCues([playerStep(ctx.roll)]);

    if (playing) this.playCues(this.groaner.update(frame, enemies.filter((enemy) => !isSleepingGuardian(enemy)), ctx));

    if (player.weaponIndex !== this.lastWeapon) {
      this.lastWeapon = player.weaponIndex;
      if (playing) this.playCues(drawCues(currentWeapon(this.me).id));
    }

    this.audio.update(frame, {
      hunted: enemies.some((enemy) => enemy.act?.mode !== "dormant") && status !== "won",
      strain: readStrain(player.health, player.maxHealth),
      ending: status === "dead" ? "dead" : status === "won" ? "won" : "none",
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
        if (this.sim.status !== "playing") this.restart();
        else this.reloadQueued = true;
      });
      const togglePause = (): void => {
        // Inside the notes, the key steps back one screen; from the plain card it resumes.
        if (this.manualPause && this.pauseView !== "menu") {
          this.pausePress("back");
          return;
        }
        if (this.sim.status === "playing" || this.manualPause) this.setManualPause(!this.manualPause);
      };
      keyboard.on("keydown-P", togglePause);
      keyboard.on("keydown-ESC", togglePause);
      keyboard.on("keydown-V", () => (this.meleeQueued = true));
      keyboard.on("keydown-G", () => (this.grenadeQueued = true));
      keyboard.on("keydown-ONE", () => (this.selectQueued = 0));
      keyboard.on("keydown-TWO", () => (this.selectQueued = 1));
    }

    this.input.on("wheel", (_pointer: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      this.cycleWeapon(dy > 0 ? 1 : -1);
    });

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.paused) return;
      if (this.manualPause) {
        const hit = this.pauseButtons.find((button) => button.rect.contains(pointer.x, pointer.y));
        if (hit) this.pausePress(hit.id);
        else if (this.pauseView === "menu") this.setManualPause(false);
        return;
      }
      if (!this.net && this.sim.status === "playing" && Math.hypot(pointer.x - this.layoutNow.pauseHome.x, pointer.y - this.layoutNow.pauseHome.y) <= PAUSE_RADIUS * this.layoutNow.u) {
        this.setManualPause(true);
        return;
      }
      if (this.reading.left > 0 && this.noteBox?.contains(pointer.x, pointer.y)) {
        this.reading.left = 0;
        return;
      }
      if (this.sim.status !== "playing") {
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

      // Only the circle round the move stick's base moves the player.
      const { moveHome, u } = this.layoutNow;
      if (Math.hypot(pointer.x - moveHome.x, pointer.y - moveHome.y) <= STICK_RADIUS * PAD_GRAB * u) {
        if (this.moveStick) return;
        this.moveStick = { id: pointer.id, originX: moveHome.x, originY: moveHome.y, x: pointer.x, y: pointer.y };
        return;
      }

      // Everywhere else, the left side included, is the trigger, aimed at the touch.
      if (!this.fireTouch) {
        this.fireTouch = { id: pointer.id, x: pointer.x, y: pointer.y, lock: null };
        // Aimed now, not on the next step: a quick tap can be over before one runs.
        this.aimFromTouch(this.fireTouch);
        this.fireTapped = true;
      }
    });

    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (this.moveStick?.id === pointer.id) {
        this.moveStick.x = pointer.x;
        this.moveStick.y = pointer.y;
      }
      if (this.fireTouch?.id === pointer.id) {
        this.fireTouch.x = pointer.x;
        this.fireTouch.y = pointer.y;
      }
    });

    const release = (pointer: Phaser.Input.Pointer): void => {
      if (this.usePointer === pointer.id) this.usePointer = null;
      if (this.moveStick?.id === pointer.id) this.moveStick = null;
      if (this.fireTouch?.id === pointer.id) this.fireTouch = null;
    };
    this.input.on("pointerup", release);
    this.input.on("pointerupoutside", release);
  }

  /** Twice a second, looks for a medal the run has just earned: a toast, and it is kept at once so quitting does not lose it. */
  private checkMedals(): void {
    if (this.sim.status !== "playing" || this.sim.time < this.medalClock) return;
    this.medalClock = this.sim.time + 0.5;
    for (const id of earnedMedals(this.sim)) {
      if (this.medalsSeen.has(id)) continue;
      this.medalsSeen.add(id);
      const medal = medalById(id);
      if (!medal) continue;
      this.runMedals.push(medal.name);
      this.progress = { ...this.progress, medals: mergeMedals(this.progress.medals, [id]) };
      saveProgress(this.progress);
      this.hint = { text: `MEDAL: ${medal.name.toUpperCase()}`, left: 3.2 };
    }
  }

  private pressButton(name: ButtonName, pointerId: number): void {
    switch (name) {
      case "reload":
        this.reloadQueued = true;
        return;
      case "swap":
        this.cycleWeapon(1);
        return;
      case "melee":
        this.meleeQueued = true;
        return;
      case "grenade":
        this.grenadeQueued = true;
        return;
      case "use":
        // Held: it rebuilds a window while it is down, and buys on the touch.
        this.usePointer = pointerId;
        this.useQueued = true;
        return;
    }
  }

  private padVector(pad: Pad | null): Point {
    if (!pad) return { x: 0, y: 0 };
    const radius = STICK_RADIUS * this.layoutNow.u;
    const dx = (pad.x - pad.originX) / radius;
    const dy = (pad.y - pad.originY) / radius;
    const length = Math.hypot(dx, dy);
    return length > 1 ? { x: dx / length, y: dy / length } : { x: dx, y: dy };
  }

  /** Reads the controls for one step. Exposed so tests can check where a thumb or the mouse points. */
  readInput(): PlayerInput {
    const key = (name: string): number => (this.keys?.[name]?.isDown ? 1 : 0);
    let move = { x: key("D") + key("RIGHT") - key("A") - key("LEFT"), y: key("S") + key("DOWN") - key("W") - key("UP") };
    if (this.moveStick) move = stickMove(this.padVector(this.moveStick));

    const player = this.me;
    let held = this.fireTapped;
    this.fireTapped = false;

    if (this.fireTouch) {
      this.aimFromTouch(this.fireTouch);
      held = true;
    } else if (!this.touch) {
      const pointer = this.input.mousePointer;
      const world = this.screenToWorld(pointer.x, pointer.y);
      this.aimAngle = Math.atan2(world.y - player.pos.y, world.x - player.pos.x);
      held = held || pointer.leftButtonDown();
    }

    const fire = readTrigger(this.trigger, held, currentWeapon(this.me).automatic, STEP_SECONDS);
    return {
      move,
      aim: this.aimAngle,
      fire,
      reload: this.reloadQueued,
      interact: key("E") + key("F") > 0 || this.usePointer !== null || this.useQueued,
      selectWeapon: this.selectQueued,
      melee: this.meleeQueued,
      grenade: this.grenadeQueued,
    };
  }

  /**
   * Points the gun where the thumb is: at the zombie it is locked on to (led, since bullets take time to arrive),
   * otherwise at the spot it is touching.
   */
  private aimFromTouch(touch: FireTouch): void {
    const { walls } = this.sim;
    const player = this.me;
    const { u } = this.layoutNow;
    const thumb = { x: touch.x, y: touch.y };
    const targets = this.targets();
    const over = targetUnder(this.screenToWorld(touch.x, touch.y), targets, (LOCK_SLACK * u) / this.zoom, player.pos, walls);
    touch.lock = updateLock(touch.lock, thumb, over, targets, (target) => lineOfSight(player.pos, target.pos, walls), LOCK_BREAK * u);
    const locked = touch.lock ? targets.find((target) => target.id === touch.lock?.id) : undefined;
    if (locked) {
      const at = leadPoint(player.pos, locked, currentWeapon(this.me).projectileSpeed);
      this.aimAngle = Math.atan2(at.y - player.pos.y, at.x - player.pos.x);
      return;
    }
    const me = this.worldToScreen(player.pos.x, player.pos.y);
    this.aimAngle = aimToward(me, thumb, AIM_MIN_REACH * u, this.aimAngle);
  }

  /** Every zombie as aiming sees it. */
  private targets(): Target[] {
    // A sleeping guardian cannot be hit, so aim and tap-lock leave it alone.
    return this.sim.enemies.filter((enemy) => !isDormant(enemy)).map((enemy) => {
      const seen = this.motion.get(enemy.id);
      return { id: enemy.id, pos: enemy.pos, radius: enemyDef(enemy.defId).radius, vel: { x: seen?.vx ?? 0, y: seen?.vy ?? 0 } };
    });
  }

  /** After a step: how far each zombie moved, as a speed, kept smooth. Zombies that are gone are forgotten. */
  private trackMotion(dt: number = STEP_SECONDS): void {
    const live = new Set<number>();
    for (const enemy of this.sim.enemies) {
      live.add(enemy.id);
      const before = this.motion.get(enemy.id);
      if (!before) {
        this.motion.set(enemy.id, { x: enemy.pos.x, y: enemy.pos.y, vx: 0, vy: 0 });
        continue;
      }
      const vx = (enemy.pos.x - before.x) / dt;
      const vy = (enemy.pos.y - before.y) / dt;
      before.vx += (vx - before.vx) * VELOCITY_BLEND;
      before.vy += (vy - before.vy) * VELOCITY_BLEND;
      before.x = enemy.pos.x;
      before.y = enemy.pos.y;
    }
    for (const id of this.motion.keys()) if (!live.has(id)) this.motion.delete(id);
  }

  private cycleWeapon(direction: number): void {
    const count = this.me.weaponIds.length;
    this.selectQueued = (this.me.weaponIndex + direction + count) % count;
  }

  /** The button under a touch, preferring the nearest when two are close. */
  private buttonAt(x: number, y: number): ButtonName | null {
    const { buttons, u } = this.layoutNow;
    const reach = (BUTTON_RADIUS + 6) * u;
    let best: ButtonName | null = null;
    let bestDistance = Infinity;
    for (const name of BUTTON_NAMES) {
      if (name === "swap" && this.me.weaponIds.length < 2) continue;
      if (name === "grenade" && this.me.grenades <= 0) continue;
      const dist = Math.hypot(x - buttons[name].x, y - buttons[name].y);
      if (dist <= reach && dist < bestDistance) {
        best = name;
        bestDistance = dist;
      }
    }
    return best;
  }

  private restart(): void {
    // A shared run ends for everyone; a new one starts from the lobby.
    if (this.net) return;
    this.sim = this.newRun();
    this.lastStatus = "playing";
    // Died in the town: the next run is back on the farm, so the world is drawn again.
    if (this.sim.arena !== this.builtArena) this.rebuildWorld();
    for (const sprite of this.enemySprites.values()) sprite.body.destroy();
    this.enemySprites.clear();
    for (const corpse of this.corpses) corpse.image.destroy();
    this.corpses = [];
    for (const g of this.barrelGfx.values()) g.destroy();
    this.barrelGfx.clear();
    for (const rig of this.rigs.values()) rig.strideAt = null;
    this.result = null;
    this.medalsSeen = new Set(this.progress.medals);
    this.runMedals = [];
    this.hitMarks = [];
    this.medalClock = 0;
    this.audio.reset();
    this.groaner.reset();
    this.playerSteps.reset();
    this.lastPlayerPos = null;
    this.lastWeapon = this.me.weaponIndex;
    this.aimAngle = 0;
    this.fireTouch = null;
    this.fireTapped = false;
    this.trigger = newTrigger();
    this.motion.clear();
    this.usePointer = null;
    this.useQueued = false;
    this.meleeQueued = false;
    this.grenadeQueued = false;
    this.hint.left = 0;
    this.particles = [];
    this.splats = [];
    this.drops = [];
    this.gunFx.clear();
    this.bossFx.clear();
    this.personFx.clear();
    for (const entry of this.popups) {
      entry.life = 0;
      entry.text.setVisible(false);
    }
    this.accumulator = 0;
    this.banner.left = 0;
    this.reading.left = 0;
    this.cam = { x: this.me.pos.x, y: this.me.pos.y };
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
    // Down or sitting out, the camera follows whoever is still up.
    const watching = isDown(this.me) ? livePlayers(this.sim)[0] ?? this.me : this.me;
    const target = this.clampCamera(watching.pos.x, watching.pos.y);
    const blend = Math.min(1, CAMERA_FOLLOW_RATE * frame);
    this.cam.x += (target.x - this.cam.x) * blend;
    this.cam.y += (target.y - this.cam.y) * blend;
    const { width, height } = this.layoutNow;
    this.cameras.main.setScroll(this.cam.x + this.gunFx.kick.x - width / 2, this.cam.y + this.gunFx.kick.y - height / 2);
  }

  private worldToScreen(x: number, y: number): Point {
    const { width, height } = this.layoutNow;
    const kick = this.gunFx?.kick ?? { x: 0, y: 0 };
    return { x: (x - this.cam.x - kick.x) * this.zoom + width / 2, y: (y - this.cam.y - kick.y) * this.zoom + height / 2 };
  }

  private screenToWorld(x: number, y: number): Point {
    const { width, height } = this.layoutNow;
    const kick = this.gunFx?.kick ?? { x: 0, y: 0 };
    return { x: (x - width / 2) / this.zoom + this.cam.x + kick.x, y: (y - height / 2) / this.zoom + this.cam.y + kick.y };
  }

  /* --------------------------------------------------------------- reactions */

  private react(event: SimEvent): void {
    switch (event.type) {
      case "shot":
        this.burst(event.pos.x, event.pos.y, 3, 0xffe066, 60, 0.08);
        if (event.player !== this.localPlayer) break;
        this.gunFx.shot();
        // A phone's thumb feels the pistol and the shotgun, not every round of a spray.
        this.buzz(currentWeapon(this.me).id === "shotgun" ? 30 : currentWeapon(this.me).id === "pistol" ? 14 : 0);
        break;
      case "hit":
        if (event.target === "enemy") this.markHit(event.pos, event.precision ? 0xffd34d : 0xffffff, event.precision ? 7 : 5, 0.14);
        if (event.target === "enemy" && event.angle !== undefined) {
          // A thick red spray out the far side, drops that stay on the ground, and a puff at the wound.
          const blood = event.precision ? 0x9c1f26 : 0x8f1d22;
          this.sprayAt(event.pos, event.angle, event.precision ? 18 : 12, blood, event.precision ? 280 : 230, 0.55, 1.7);
          this.burst(event.pos.x, event.pos.y, event.precision ? 7 : 4, blood, 90, 0.3);
          for (const spot of bloodSpots(event.angle, this.lowQuality ? 1 : event.precision ? 3 : 2, event.precision ? 70 : 50, Math.random)) this.addDrop(event.pos.x + spot.dx, event.pos.y + spot.dy, spot.r, blood);
          if (event.precision) this.burst(event.pos.x, event.pos.y, 3, 0xffd34d, 120, 0.18);
        } else if (event.target === "player") {
          // Whatever hit the player throws them back the way the blow was going, with blood along it.
          const at = (this.sim.players[event.player ?? this.localPlayer] ?? this.me).pos;
          if (event.player === undefined || event.player === this.localPlayer) this.personFx.hurt(at, event.pos);
          this.sprayAt({ x: at.x, y: at.y }, Math.atan2(at.y - event.pos.y, at.x - event.pos.x), 9, 0xc01820, 200, 0.35);
        } else {
          this.burst(event.pos.x, event.pos.y, event.precision ? 8 : 5, event.precision ? 0xffd34d : 0xc8ffb8, event.precision ? 170 : 120, 0.25);
        }
        if (event.target === "player" && (event.player === undefined || event.player === this.localPlayer)) {
          this.cameras.main.shake(90, 0.004);
          this.buzz(28);
        }
        break;
      case "wall":
        this.burst(event.pos.x, event.pos.y, 3, 0x9fb0c8, 80, 0.2);
        break;
      case "melee":
        // The blade is drawn sweeping across by PersonFx. Sparks and a thump if it landed.
        if (event.player === this.localPlayer) this.personFx.knife();
        if (event.hit) {
          this.burst(event.pos.x + Math.cos(event.aim) * 26, event.pos.y + Math.sin(event.aim) * 26, 9, 0xe8eef7, 140, 0.18);
          this.cameras.main.shake(60, 0.003);
        }
        break;
      case "bite":
        this.personFx.bite(event.id, event.pos, event.angle, event.hit);
        break;
      case "kill": {
        this.markHit(event.pos, 0xff4a3a, 10, 0.3);
        const color = KILL_COLOR[event.defId] ?? 0x8f1d22;
        const def = enemyDef(event.defId);
        if (event.angle !== undefined) {
          this.sprayAt(event.pos, event.angle, 14, color, 260, 0.55);
          // The pool is thrown ahead of the body, a little way along the blow.
          const ahead = def.radius * 0.8;
          this.addSplat(event.pos.x + Math.cos(event.angle) * ahead, event.pos.y + Math.sin(event.angle) * ahead, def.radius * 1.2, color, 0.3, 7);
        } else {
          this.burst(event.pos.x, event.pos.y, 12, color, 200, 0.5);
          this.addSplat(event.pos.x, event.pos.y, def.radius * 1.2, color, 0.3, 7);
        }
        this.dropCorpse(event.id, event.defId, event.pos, event.angle);
        if (event.points > 0 && (event.by === null || event.by === this.localPlayer)) this.popup(event.pos, `+${event.points}`, event.points > def.score ? "#ffe9a8" : "#d9ffcf", 14);
        break;
      }
      case "barrel":
        this.burst(event.pos.x, event.pos.y, 50, 0xff8a3d, 460, 0.65);
        this.addSplat(event.pos.x, event.pos.y, BARRELS.blastRadius * 0.45, 0x0b0b0b, 0.55, 14);
        this.cameras.main.shake(220, 0.008);
        this.buzz(70);
        break;
      case "throw":
        this.buzz(12);
        break;
      case "spitwind":
        this.burst(event.pos.x + Math.cos(event.angle) * 14, event.pos.y + Math.sin(event.angle) * 14, 5, 0xb6ff5a, 50, 0.4);
        break;
      case "spit":
        this.burst(event.pos.x + Math.cos(event.angle) * 16, event.pos.y + Math.sin(event.angle) * 16, 6, 0xb6ff5a, 130, 0.3);
        break;
      case "spitburst":
        this.burst(event.pos.x, event.pos.y, event.hit ? 12 : 6, 0x8fd13a, event.hit ? 170 : 110, 0.35);
        this.addSplat(event.pos.x, event.pos.y, event.hit ? 12 : 9, 0x6fa83a, 0.35, 6);
        break;
      case "blast":
        this.burst(event.pos.x, event.pos.y, this.lowQuality ? 24 : 60, 0xffa04a, 520, 0.7);
        this.burst(event.pos.x, event.pos.y, this.lowQuality ? 8 : 18, 0xfff1a8, 260, 0.35);
        this.addSplat(event.pos.x, event.pos.y, event.radius * 0.4, 0x0b0b0b, 0.5, 14);
        this.cameras.main.shake(260, 0.009);
        this.buzz(80);
        break;
      case "burst":
        this.burst(event.pos.x, event.pos.y, this.lowQuality ? 14 : 30, 0xb7e05a, 300, 0.55);
        this.addSplat(event.pos.x, event.pos.y, event.radius * 0.5, 0x9fd13a, 0.32, 9);
        this.cameras.main.shake(120, 0.005);
        break;
      case "waveclear":
        this.banner = { text: event.flawless ? `ROUND ${event.number} OVER\nFLAWLESS  +${event.flawless}` : `ROUND ${event.number} OVER`, left: 2.4, size: 26 };
        break;
      case "pickup":
        this.burst(event.pos.x, event.pos.y, 14, PICKUP_COLORS[event.kind], 150, 0.6);
        this.hint = { text: PICKUP_NAMES[event.kind], left: 1.8 };
        break;
      case "wave":
        this.banner = { text: event.finale ? `ROUND ${event.number}\nTHE MAYOR` : isHoundRound(event.number) ? `ROUND ${event.number}\nSPRINTERS` : `ROUND ${event.number}`, left: 2.4, size: 30 };
        break;
      case "board":
        if (event.kind !== "fix") this.personFx.tear(event.pos, this.sim.enemies);
        // Splinters, and a bigger crash when the last board goes.
        this.burst(event.pos.x, event.pos.y, event.kind === "gone" ? 18 : 7, COLORS.wood, event.kind === "gone" ? 240 : 130, 0.45);
        if (event.kind === "gone") this.cameras.main.shake(100, 0.004);
        break;
      case "buy":
        if (event.player !== this.localPlayer) break;
        this.hint = { text: event.what === "door" ? "DOOR OPENED" : event.what === "gun" ? "NEW GUN" : event.what === "grenade" ? "FRAG" : "AMMO", left: 1.4 };
        this.buzz(25);
        break;
      case "portal":
        this.burst(event.from.x, event.from.y, 30, 0x8a6aff, 300, 0.6);
        this.cameras.main.flash(260, 150, 110, 255);
        this.hint = { text: event.inside ? "THE SECRET ROOM" : "BACK IN THE LAIR", left: 2 };
        this.buzz(40);
        this.burst(event.to.x, event.to.y, 30, 0x9fe8ff, 300, 0.6);
        break;
      case "boxspin":
        this.hint = { text: "MYSTERY BOX", left: event.seconds };
        break;
      case "boxland":
        this.burst(event.pos.x, event.pos.y - 40, 26, 0xfff0a0, 300, 0.6);
        this.hint = { text: event.name.toUpperCase(), left: 2.4 };
        this.buzz(30);
        break;
      case "boxtake":
        if (event.player !== this.localPlayer) break;
        if (event.taken) {
          this.burst(event.pos.x, event.pos.y - 40, 40, 0xb583ff, 360, 0.7);
          this.hint = { text: `${event.name.toUpperCase()} TAKEN`, left: 1.8 };
        } else this.hint = { text: "IT GOT AWAY", left: 1.6 };
        break;
      case "shatter":
        this.burst(event.pos.x, event.pos.y, 14, 0xc9f4ff, 280, 0.5);
        break;
      case "pack":
        if (event.player !== this.localPlayer) break;
        this.burst(event.pos.x, event.pos.y, 40, 0xb583ff, 380, 0.7);
        this.cameras.main.flash(160, 190, 150, 255);
        this.hint = { text: `${event.name.toUpperCase()}`, left: 2.2 };
        this.buzz(60);
        break;
      case "power":
        this.burst(event.pos.x, event.pos.y, 40, 0xffe066, 380, 0.7);
        this.cameras.main.flash(220, 255, 240, 160);
        this.cameras.main.shake(160, 0.006);
        this.hint = { text: "THE MACHINES HAVE POWER", left: 3 };
        this.buzz(70);
        break;
      case "log":
        this.reading = { title: event.title, text: event.text, left: event.first ? 14 : 10 };
        break;
      case "fuse":
        this.burst(event.pos.x, event.pos.y, 18, 0xffe066, 220, 0.5);
        this.hint = { text: `FUSE ${event.have}/${event.of}`, left: 2.2 };
        this.buzz(40);
        break;
      case "lockdown":
        this.cameras.main.shake(300, 0.01);
        this.banner = { text: "LOCKDOWN\nHOLD OUT", left: 3, size: 32 };
        this.buzz(120);
        break;
      case "eggdone":
        this.burst(event.pos.x, event.pos.y, 70, 0xffe066, 520, 0.8);
        this.cameras.main.flash(260, 255, 240, 170);
        this.cameras.main.shake(260, 0.01);
        this.banner = { text: "SYSTEM RESET\nGUNS UPGRADED", left: 3.5, size: 28 };
        this.buzz(160);
        break;
      case "bossrise":
        this.cameras.main.shake(500, 0.008);
        this.banner = { text: `${event.title} IS WAITING\nIN THE EAST YARD`, left: 4, size: 24 };
        this.buzz(160);
        break;
      case "bosswake":
        this.burst(event.pos.x, event.pos.y, 60, 0x8f1d22, 420, 0.8);
        this.cameras.main.shake(700, 0.012);
        this.banner = { text: `${event.title}\nIS COMING`, left: 3.5, size: 30 };
        this.buzz(240);
        break;
      case "rage":
        this.bossFx.rage(event.pos, event.phase);
        this.burst(event.pos.x, event.pos.y, 50, 0xff3b30, 380, 0.7);
        this.cameras.main.flash(180, 255, 80, 60);
        this.cameras.main.shake(600, 0.011);
        this.banner = { text: event.phase >= 2 ? "IT IS ENRAGED" : "IT IS ANGRY", left: 2.4, size: 28 };
        this.buzz(200);
        break;
      case "roar":
        this.cameras.main.shake(500, 0.009);
        this.burst(event.pos.x, event.pos.y, 22, 0x6b1b1f, 260, 0.6);
        this.hint = { text: "IT ROARS", left: 1.6 };
        this.buzz(120);
        break;
      case "charge":
        this.hint = { text: "CHARGE: MOVE SIDEWAYS", left: 1.2 };
        break;
      case "leapwind":
        this.hint = { text: "LEAP: MOVE SIDEWAYS", left: 1.2 };
        break;
      case "scream":
        this.cameras.main.shake(260, 0.006);
        this.burst(event.pos.x, event.pos.y, 20, 0xe9a8ff, event.radius, 0.5);
        this.hint = { text: "SCREAM: THEY ARE FASTER", left: 1.6 };
        break;
      case "puddle":
        this.addSplat(event.pos.x, event.pos.y, event.radius * 0.7, 0x6fc23a, 0.35, 8);
        break;
      case "slamwind":
        this.hint = { text: "SLAM: GET OUT OF THE RING", left: 1.2 };
        break;
      case "slam":
        this.bossFx.slam(event.pos, event.radius);
        this.cameras.main.shake(320, 0.012);
        this.burst(event.pos.x, event.pos.y, 40, 0x6b4a2a, event.radius * 2.2, 0.5);
        this.buzz(140);
        break;
      case "town":
        this.prefetchTown();
        this.progress = recordEscape(this.progress);
        saveProgress(this.progress);
        break;
      case "bossdown":
        if (event.last) this.prefetchTown();
        this.bossFx.down(event.pos);
        this.burst(event.pos.x, event.pos.y, 90, 0xb0262d, 560, 0.9);
        this.addSplat(event.pos.x, event.pos.y, 70, 0x8f1d22, 0.4, 16);
        this.cameras.main.flash(300, 255, 235, 200);
        this.cameras.main.shake(500, 0.012);
        this.banner = { text: event.goesOn ? `${event.title} IS DOWN` : event.last ? `${event.title} IS DOWN\nTHE BUS IS WAITING` : `${event.title} IS DOWN\nTAKE THE FUSE`, left: 4, size: 28 };
        this.buzz(260);
        break;
      case "perk":
        if (event.player !== this.localPlayer) {
          this.burst(event.pos.x, event.pos.y, 14, PERKS[event.perk].color, 160, 0.4);
          break;
        }
        this.burst(event.pos.x, event.pos.y, 28, PERKS[event.perk].color, 300, 0.6);
        this.hint = { text: event.name.toUpperCase(), left: 2.2 };
        this.buzz(50);
        break;
      case "denied":
        if (event.player !== this.localPlayer) break;
        this.hint = { text: event.reason === "power" ? "NEEDS POWER" : event.reason === "fuses" ? "NEEDS ALL THE FUSES" : event.reason === "owner" ? "NOT YOUR GUN" : "NOT ENOUGH POINTS", left: 1.4 };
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
        if (event.player === this.localPlayer) this.gunFx.reload();
        break;
      case "down":
        if (this.sim.players.length > 1) this.hint = { text: event.player === this.localPlayer ? "YOU'RE DOWN" : `${this.nameOf(event.player)} IS DOWN`, left: 2 };
        if (event.player === this.localPlayer) this.buzz(120);
        break;
      case "revive":
        this.hint = { text: event.target === this.localPlayer ? "YOU'RE BACK UP" : `${this.nameOf(event.target)} IS BACK UP`, left: 2 };
        this.burst(event.pos.x, event.pos.y, 20, 0x7dff3c, 180, 0.5);
        break;
      case "bleedout":
        this.hint = { text: event.player === this.localPlayer ? "YOU BLED OUT" : `${this.nameOf(event.player)} BLED OUT`, left: 2.2 };
        break;
      case "respawn":
        this.hint = { text: event.player === this.localPlayer ? "YOU'RE BACK" : `${this.nameOf(event.player)} IS BACK`, left: 2 };
        this.burst(event.pos.x, event.pos.y, 20, 0xffffff, 160, 0.5);
        break;
    }
  }

  /** A short buzz on phones that can do it, for hits and blasts. Not on desktop, and not for anyone who asked for less motion. */
  private buzz(ms: number): void {
    if (ms <= 0) return;
    if (!this.touch || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate(ms);
  }

  private addDrop(x: number, y: number, r: number, color: number): void {
    this.drops.push({ x, y, r, life: 9, max: 9, color, alpha: 0.5 });
    if (this.drops.length > 50) this.drops.splice(0, this.drops.length - 50);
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
    for (const drop of this.drops) drop.life -= frame;
    this.drops = this.drops.filter((drop) => drop.life > 0);
  }

  /** Blood thrown along the way a blow was heading. */
  private sprayAt(at: Point, angle: number, count: number, color: number, speed: number, life: number, bigger = 1): void {
    const flecks = spray(angle, this.lowQuality ? Math.ceil(count / 2) : count, speed, Math.random, bigger);
    for (const fleck of flecks) this.addParticle({ x: at.x, y: at.y, vx: fleck.vx, vy: fleck.vy, life, max: life, color, size: fleck.size });
  }

  /** Adds one particle, dropping the oldest when there are too many. */
  private addParticle(particle: (typeof this.particles)[number]): void {
    this.particles.push(particle);
    const cap = this.lowQuality ? 120 : 400;
    if (this.particles.length > cap) this.particles.splice(0, this.particles.length - cap);
  }

  /** Leave the body where it fell: the picture it died in, tipping over about its feet. */
  private dropCorpse(id: number, defId: string, pos: Point, angle: number | undefined): void {
    const sprite = this.enemySprites.get(id);
    if (!sprite) return;
    const body = sprite.body;
    const frameName = Number(body.frame.name);
    const scale = LOOKS[defId]?.scale ?? PEOPLE_SCALE;
    const feet = FEET * (scale / PEOPLE_SCALE);
    const image = this.add
      .image(pos.x, pos.y + feet, body.texture.key, frameName)
      .setOrigin(BODY_ORIGIN.x, BODY_ORIGIN.y + FEET / PEOPLE_SCALE / FRAME)
      .setScale(scale)
      .setTint(0x8a8a8a)
      .setDepth(pos.y + feet - 30);
    this.worldLayer.add(image);
    this.corpses.push({ image, age: 0, side: fallSide(angle, id) });
    const cap = this.lowQuality ? CORPSE_CAP.low : CORPSE_CAP.normal;
    while (this.corpses.length > cap) this.corpses.shift()?.image.destroy();
  }

  private updateCorpses(dt: number): void {
    for (const corpse of this.corpses) {
      corpse.age += dt;
      const pose = corpsePose(corpse.age, corpse.side);
      corpse.image.setRotation(pose.tilt).setAlpha(pose.alpha);
    }
    this.corpses = this.corpses.filter((corpse) => {
      if (corpsePose(corpse.age, corpse.side).gone) {
        corpse.image.destroy();
        return false;
      }
      return true;
    });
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

  private markHit(at: Point, color: number, size: number, life: number): void {
    if (this.hitMarks.length >= 24) this.hitMarks.shift();
    this.hitMarks.push({ x: at.x, y: at.y, life, max: life, color, size });
  }

  private updateParticles(dt: number): void {
    for (const mark of this.hitMarks) mark.life -= dt;
    this.hitMarks = this.hitMarks.filter((mark) => mark.life > 0);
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
      pauseHome: { x: right - 22 * u, y: insets.top + 24 * u },
      buttons: {
        reload: { x: right - 46 * u, y: padY - (BUTTON_RISE + 46) * u },
        swap: { x: right - 130 * u, y: padY - (BUTTON_RISE + 50) * u },
        use: { x: right - 130 * u, y: padY - (BUTTON_RISE + 50) * u - 74 * u },
        melee: { x: right - 46 * u, y: padY - (BUTTON_RISE + 46) * u - 58 * u },
        grenade: { x: right - 46 * u, y: padY - (BUTTON_RISE + 46) * u + 58 * u },
      },
    };

    this.hudCamera.setSize(width, height);
    this.vignette.setDisplaySize(width, height);
    this.night.setSize(Math.ceil(width * NIGHT.scale), Math.ceil(height * NIGHT.scale));
    this.nightStale = true;
    this.dark.setDisplaySize(width, height);

    // A phone shows about one room, so everyone in it is on screen; a desktop window shows more.
    const zoom = this.touch
      ? Phaser.Math.Clamp(height / PHONE_VIEW_HEIGHT, 0.6 * u, 3 * u)
      : Phaser.Math.Clamp(Math.min(width / 1500, height / 880), 0.4 * u, 2 * u);
    // The square is wide open, so the camera sits back and shows more of it.
    this.cameras.main.setZoom(this.sim.arena === TOWN_ARENA ? zoom * TOWN_VIEW : zoom);

    const box = this.hudBoxes();
    this.healthText.setFontSize(Math.round(10 * u)).setStroke(INK.slimeDark, Math.round(3 * u)).setPosition(box.bar.x + 8 * u, box.bar.y + box.bar.h / 2 + 1 * u);
    this.hudGun.setPosition(box.gun.x + 15 * u, box.gun.y + 11 * u);
    this.ammoText.setFontSize(Math.round(18 * u)).setOrigin(0, 0.5).setPosition(box.gun.x + 36 * u, box.gun.y + 11 * u);
    this.reserveText.setFontSize(Math.round(10 * u)).setOrigin(0, 0.5);
    this.statusText.setFontSize(Math.round(10 * u)).setPosition(box.bar.x, box.gun.y + 38 * u);
    this.roundText.setFontSize(Math.round(18 * u)).setPosition(box.badge.x, box.badge.y + 1 * u);
    this.pointsText.setFontSize(Math.round(14 * u)).setPosition(box.round.x + 55 * u, box.round.y + 10 * u);
    this.leftIcon.setDisplaySize(14 * u, 14 * u).setPosition(box.round.x + 45 * u, box.round.y + 27 * u);
    this.leftText.setFontSize(Math.round(11 * u)).setPosition(box.round.x + 55 * u, box.round.y + 27 * u);
    this.bossText.setFontSize(Math.round(12 * u)).setPosition(width / 2, insets.top + 32 * u);
    this.bannerText.setPosition(width / 2, height * 0.3);
    this.promptText.setFontSize(Math.round(14 * u)).setPosition(width / 2, height - insets.bottom - 18 * u);
    this.logText.setFontSize(Math.round(13 * u)).setWordWrapWidth(Math.min(width * 0.7, 560 * u)).setPosition(width / 2, insets.top + 64 * u);
    for (const name of BUTTON_NAMES) {
      this.buttonLabels[name].setFontSize(Math.round(9 * u)).setAlpha(0.9).setPosition(this.layoutNow.buttons[name].x, this.layoutNow.buttons[name].y);
    }
  }

  /* ------------------------------------------------------------------ draw */

  /** The Town Square's buildings, trees and rubbish, each standing on its base like the farm's. */
  private buildTownProps(place: <T extends Phaser.GameObjects.GameObject>(object: T) => T, shadows: Phaser.GameObjects.Graphics): void {
    // These came in after the first load, so they are not covered by the pixel filter set in create.
    for (const key of ["town-ground", "town-props"]) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    for (const [frame, x, y, scale, originX, originY] of TOWN_PROPS) {
      const sprite = place(this.add.image(x, y, "town-props", frame).setOrigin(originX, originY).setScale(scale).setDepth(y));
      const width = sprite.displayWidth;
      const height = sprite.displayHeight;
      if (height > TALL_PROP) {
        shadows.fillEllipse(x + width * 0.08, y - 3, width * 0.8, Math.max(10, width * 0.17));
        this.roofs.push({ sprite, box: { x: x - width * originX, y: y - height * originY, w: width, h: height }, base: y });
      }
    }
  }

  /** Everything that never changes: the ground, the fence, the farm, the signs on the walls and the shadows under them. */
  private buildWorld(): void {
    const arena = this.sim.arena;
    this.builtArena = arena;
    const fences = arena.fences ?? [];
    const place = <T extends Phaser.GameObjects.GameObject>(object: T): T => {
      this.worldLayer.add(object);
      this.worldObjects.push(object);
      return object;
    };

    // The water lies under the ground, which has the water cut out of it, so it shows through and keeps moving.
    for (const area of arena.water ?? []) {
      const make = (key: string, alpha: number) =>
        place(this.add.tileSprite(area.x, area.y, area.w, area.h, key).setOrigin(0, 0).setTileScale(WATER_SCALE).setAlpha(alpha).setDepth(DEPTH.ground - 10));
      const base = make("world-water", 1);
      const ripples = make("world-water-glint", 0.9).setDepth(DEPTH.ground - 9);
      this.waters.push({ base, ripples, flow: area.flow });
    }
    if (arena.ground) {
      place(this.add.image(0, 0, arena.ground.key).setOrigin(0, 0).setScale(arena.ground.scale).setDepth(DEPTH.ground));
    } else {
      place(this.add.tileSprite(0, 0, arena.width, arena.height, "world-grass").setOrigin(0, 0).setTileScale(GROUND_SCALE).setTint(0xa8ad8c).setDepth(DEPTH.ground));
    }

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

    // Trampled earth where the crowd stands at each gap. A painted ground has it already.
    (arena.ground ? [] : arena.barricades ?? []).forEach((barricade, index) => {
      const centre = rectCentre(barricade.rect);
      place(this.add.image(centre.x + barricade.normal.x * 70, centre.y + barricade.normal.y * 70, `world-mud-${index % 3}`).setScale(1.5).setDepth(DEPTH.decals));
    });

    // The farm, each picture standing on its base, and its shadow on the grass.
    const shadows = place(this.add.graphics().setDepth(DEPTH.decals + 1));
    shadows.fillStyle(0x000000, 0.24);
    for (const prop of arena.props) {
      if (prop.flat) {
        // Lies on the ground and is walked over: under everyone, no shadow, never see-through.
        const flat = place(this.add.image(prop.x, prop.y, `world-${prop.art}`).setOrigin(0.5, 1).setScale(prop.scale).setDepth(DEPTH.decals + 2));
        if (prop.door) this.doorProps.set(prop.door, [...(this.doorProps.get(prop.door) ?? []), flat]);
        if (prop.opens) {
          flat.setVisible(false);
          this.openedProps.set(prop.opens, [...(this.openedProps.get(prop.opens) ?? []), flat]);
        }
        continue;
      }
      const source = this.textures.get(`world-${prop.art}`).getSourceImage();
      const width = source.width * prop.scale;
      const height = source.height * prop.scale;
      const spread = SHADOW_SPREAD[prop.art] ?? 0.8;
      shadows.fillEllipse(prop.x + width * 0.08, prop.y - 3, width * spread, Math.max(10, width * 0.17));
      const sprite = place(this.add.image(prop.x, prop.y, `world-${prop.art}`).setOrigin(0.5, 1).setScale(prop.scale).setDepth(prop.y));
      if (prop.door) this.doorProps.set(prop.door, [...(this.doorProps.get(prop.door) ?? []), sprite]);
      if (height > TALL_PROP) this.roofs.push({ sprite, box: { x: prop.x - width / 2, y: prop.y - height, w: width, h: height }, base: prop.y });
    }

    if (arena === TOWN_ARENA) this.buildTownProps(place, shadows);
    if (arena.secret) this.buildSecret(arena.secret, place);
    for (const rect of fences) this.buildFence(rect, place);
    for (const piece of arena.fencePieces ?? []) {
      // A section of fence picture, turned to the way the run goes there.
      const rail = this.add.image(piece.x, piece.y, "world-fence-rail").setScale(FENCE_SCALE).setOrigin(0.5, 0.5).setAngle(piece.angle).setDepth(piece.y);
      rail.setY(piece.y + 12 - (rail.height * FENCE_SCALE * Math.cos((piece.angle * Math.PI) / 180)) / 2);
      place(rail);
    }

    // The wooden gate, planks for each window, and the sign hung on the wall for each gun.
    for (const barricade of arena.barricades ?? []) {
      const horizontal = barricade.rect.w >= barricade.rect.h;
      const depth = horizontal ? barricade.rect.y + barricade.rect.h + 3 : barricade.rect.y + barricade.rect.h / 2;
      this.boardGfx.set(barricade.id, place(this.add.graphics().setDepth(depth)));
    }
    for (const door of arena.doors ?? []) {
      this.gateGfx.set(door.id, place(this.add.graphics().setDepth(door.rect.y + door.rect.h / 2)));
      const centre = rectCentre(door.rect);
      this.addPriceTag(door.id, centre.x, centre.y - 52, door.cost > 0 ? String(door.cost) : door.needsPower ? "NEEDS POWER" : "FREE");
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
    for (const crate of arena.grenadeBuys ?? []) {
      // The same board as a wall gun, with a frag drawn on it.
      const depth = crate.face.y + 40;
      const board = place(this.add.graphics().setDepth(depth));
      board.fillStyle(0x1b2820, 0.94);
      board.fillRoundedRect(crate.face.x - 40, crate.face.y - 20, 80, 40, 5);
      board.lineStyle(2, 0xd9a441, 1);
      board.strokeRoundedRect(crate.face.x - 40, crate.face.y - 20, 80, 40, 5);
      board.fillStyle(0xcfe3a8, 1);
      board.fillCircle(crate.face.x, crate.face.y - 4, 8);
      board.fillStyle(0x6f8a4a, 1);
      board.fillRect(crate.face.x - 3, crate.face.y - 15, 6, 4);
      this.buyBoards.set(crate.id, board);
      this.addPriceTag(crate.id, crate.face.x, crate.face.y + 12, String(GRENADES.cost));
    }
    for (const machine of arena.perks ?? []) {
      const perk = PERKS[machine.perk];
      const depth = machine.face.y + 40;
      const board = place(this.add.graphics().setDepth(depth));
      board.fillStyle(0x151a22, 0.96);
      board.fillRoundedRect(machine.face.x - 44, machine.face.y - 24, 88, 48, 5);
      board.lineStyle(2, perk.color, 1);
      board.strokeRoundedRect(machine.face.x - 44, machine.face.y - 24, 88, 48, 5);
      this.buyBoards.set(machine.id, board);
      this.addPriceTag(machine.id, machine.face.x, machine.face.y - 7, perk.name.toUpperCase());
      this.addPriceTag(`${machine.id}-price`, machine.face.x, machine.face.y + 10, String(perk.cost));
    }
    if (arena.egg?.exit) this.addPriceTag("exit", arena.egg.exit.face.x, arena.egg.exit.face.y, "THE BUS");
    if (arena.egg) {
      const { face } = arena.egg.generator;
      this.generatorBoard = place(this.add.graphics().setDepth(face.y + 40));
      this.addPriceTag("generator", face.x, face.y - 2, "GENERATOR");
    }
    for (const machine of arena.packs ?? []) {
      // The upgrade machine's panel: the same board as a wall gun, in purple, with its name and price.
      const depth = machine.face.y + 40;
      const board = place(this.add.graphics().setDepth(depth));
      board.fillStyle(0x24153a, 0.96);
      board.fillRoundedRect(machine.face.x - 44, machine.face.y - 24, 88, 48, 5);
      board.lineStyle(2, 0xb583ff, 1);
      board.strokeRoundedRect(machine.face.x - 44, machine.face.y - 24, 88, 48, 5);
      this.buyBoards.set(machine.id, board);
      this.addPriceTag(machine.id, machine.face.x, machine.face.y - 7, PACK.label.toUpperCase());
      this.addPriceTag(`${machine.id}-price`, machine.face.x, machine.face.y + 10, String(machine.cost));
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

  /** The secret room's floor, its mystery box and its two portals. */
  private buildSecret(secret: SecretRoom, place: <T extends Phaser.GameObjects.GameObject>(object: T) => T): void {
    // Everything below the map is black, so the forest never shows beside the room.
    place(this.add.rectangle(0, this.sim.arena.height - SECRET_VOID, this.sim.arena.width, SECRET_VOID, 0x07060c).setOrigin(0, 0).setDepth(DEPTH.ground + 1));
    place(this.add.image(secret.rect.x, secret.rect.y, "world-secret-room").setOrigin(0, 0).setScale(2).setDepth(DEPTH.ground + 2));
    place(this.add.image(secret.box.pos.x, secret.box.pos.y, "world-mystery-box").setOrigin(0.5, 1).setScale(1.9).setDepth(secret.box.pos.y));
    const swirl = (at: Vec, depth: number): Phaser.GameObjects.Image =>
      place(this.add.image(at.x, at.y, "world-portal").setScale(2.1).setDepth(depth).setVisible(false));
    this.portalIn = swirl(secret.portal, secret.portal.y + 8);
    this.portalBack = swirl(secret.back, secret.back.y - 4);
    this.portalGlow = [secret.portal, secret.back].map((at) => place(this.add.image(at.x, at.y, "world-portal").setScale(3.1).setAlpha(0.25).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.flat).setVisible(false)));
    this.boxGun = place(this.add.image(secret.box.pos.x, secret.box.pos.y - 70, "gun-pistol").setDepth(DEPTH.effects - 2).setVisible(false));
    this.addPriceTag("box", secret.box.face.x, secret.box.face.y - 22, "MYSTERY BOX");
    this.addPriceTag("box-price", secret.box.face.x, secret.box.face.y - 6, String(secret.boxCost));
    this.addPriceTag("back", secret.back.x, secret.back.y - 52, "BACK");
  }

  /** The portals turn, the box spins through its guns and holds the one it landed on out to be taken. */
  private updateSecret(): void {
    const secret = this.sim.arena.secret;
    if (!secret) return;
    const now = this.time.now;
    const inside = this.sim.secret;
    const open = this.sim.egg.stage === "done" && !inside;
    this.portalIn?.setVisible(open).setAngle(now / 12);
    this.portalBack?.setVisible(inside).setAngle(now / 12);
    this.portalGlow[0]?.setVisible(open).setAngle(-now / 20).setAlpha(0.2 + 0.1 * Math.sin(now / 240));
    this.portalGlow[1]?.setVisible(inside).setAngle(-now / 20).setAlpha(0.2 + 0.1 * Math.sin(now / 240));
    const box = this.sim.box;
    const tag = (id: string): Phaser.GameObjects.Text | undefined => this.priceTags.find((entry) => entry.id === id)?.text;
    tag("box")?.setVisible(inside && !box);
    tag("box-price")?.setVisible(inside && !box);
    tag("back")?.setVisible(inside);
    if (!this.boxGun) return;
    if (!inside || !box) {
      this.boxGun.setVisible(false);
      return;
    }
    // While it spins the picture flicks through the guns it could give; once it lands it bobs and blinks as the time runs out.
    const spinning = box.rolling > 0;
    const id = spinning ? secret.guns[Math.floor(now / 110) % secret.guns.length] : box.gun;
    const art = GUN_ART[id];
    this.boxGun
      .setTexture(`gun-${id}`)
      .setScale(Math.min(3.2, 90 / (art?.w ?? 30)))
      .setPosition(secret.box.pos.x, secret.box.pos.y - 74 + (spinning ? 0 : Math.sin(now / 260) * 5))
      .setAlpha(!spinning && box.offer < 2.5 ? 0.5 + 0.5 * Math.sin(now / 70) ** 2 : 1)
      .setVisible(true);
  }

  /** A price hung in the world, over a wall gun or a gate. */
  private addPriceTag(id: string, x: number, y: number, label: string): void {
    const text = this.add
      .text(x, y, label, { fontFamily: HUD_FONT, fontStyle: HUD_WEIGHT, fontSize: "12px", color: INK.gold, stroke: INK.stroke, strokeThickness: 4 })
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
      for (const sprite of this.doorProps.get(door.id) ?? []) sprite.setVisible(!open);
      for (const sprite of this.openedProps.get(door.id) ?? []) sprite.setVisible(open);
      // A gate with its own picture (the broken bridge, the rockfall, the plant's steel gate) is not drawn over again with a bar.
      if (open || this.doorProps.has(door.id)) continue;
      const { rect } = door;
      const x = rect.x + rect.w / 2;
      if (rect.w > rect.h) {
        // A gate across a doorway in a wall that runs across the map: a bar with a brace over it.
        const y = rect.y + rect.h / 2;
        g.fillStyle(COLORS.door, 1);
        g.fillRect(rect.x, y - 5, rect.w, 10);
        g.lineStyle(2, COLORS.doorEdge, 0.9);
        g.strokeRect(rect.x, y - 5, rect.w, 10);
        g.lineStyle(4, COLORS.wood, 1);
        g.lineBetween(rect.x + 12, y - 8, rect.x + rect.w - 12, y + 8);
        g.lineBetween(rect.x + rect.w - 12, y - 8, rect.x + 12, y + 8);
        continue;
      }
      // A gate: two posts, a rail between them top and bottom, and a brace across.
      g.fillStyle(COLORS.door, 1);
      g.fillRect(x - 5, rect.y - 6, 10, rect.h);
      g.lineStyle(2, COLORS.doorEdge, 0.9);
      g.strokeRect(x - 5, rect.y - 6, 10, rect.h);
      g.lineStyle(4, COLORS.wood, 1);
      g.lineBetween(x - 8, rect.y + 2, x + 8, rect.y + rect.h - 12);
      g.lineBetween(x + 8, rect.y + 2, x - 8, rect.y + rect.h - 12);
    }
    // The machines are dim until the power is on, and each one's price only shows where the player can reach it.
    const live = this.sim.power;
    for (const machine of arena.perks ?? []) {
      const here = roomOpen(this.sim, machine.room);
      const owned = this.me.perks.includes(machine.perk);
      this.priceTags.find((entry) => entry.id === machine.id)?.text.setVisible(here);
      const perk = PERKS[machine.perk];
      const tag = this.priceTags.find((entry) => entry.id === `${machine.id}-price`)?.text;
      tag?.setVisible(here && !owned);
      // Before the generator is on, a perk with an early price shows that one.
      tag?.setText(String(this.sim.power ? perk.cost : perk.earlyCost ?? perk.cost));
      this.buyBoards.get(machine.id)?.setAlpha(here ? (live || PERKS[machine.perk].earlyCost !== undefined ? 1 : 0.5) : 0.4);
    }
    if (arena.egg?.exit) this.priceTags.find((entry) => entry.id === "exit")?.text.setVisible(this.sim.egg.stage === "done" && roomOpen(this.sim, arena.egg.exit.room)).setColor("#9fe870");
    if (arena.egg && this.generatorBoard) {
      const { face, room } = arena.egg.generator;
      const here = roomOpen(this.sim, room);
      const stage = this.sim.egg.stage;
      const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 160);
      const g = this.generatorBoard;
      g.clear();
      g.fillStyle(stage === "lockdown" ? 0x3a1010 : 0x1a1a1a, 0.96);
      g.fillRoundedRect(face.x - 40, face.y - 18, 80, 36, 5);
      g.lineStyle(2, stage === "lockdown" ? 0xff4d4d : stage === "done" ? 0xffe066 : 0x777777, stage === "lockdown" ? 0.5 + 0.5 * pulse : 1);
      g.strokeRoundedRect(face.x - 40, face.y - 18, 80, 36, 5);
      g.setAlpha(here ? 1 : 0.4);
      this.priceTags.find((entry) => entry.id === "generator")?.text.setVisible(here).setColor(stage === "lockdown" ? "#ff7d7d" : stage === "done" ? "#ffe066" : "#9aa3af");
    }
    for (const machine of arena.packs ?? []) {
      const here = roomOpen(this.sim, machine.room);
      this.priceTags.find((entry) => entry.id === machine.id)?.text.setVisible(here);
      this.priceTags.find((entry) => entry.id === `${machine.id}-price`)?.text.setVisible(here);
      this.buyBoards.get(machine.id)?.setAlpha(here ? (live ? 1 : 0.5) : 0.45);
    }
    // A wall gun's sign is bright while it is in a half of the lot the player can reach, and dim while it is behind the gate.
    for (const buy of arena.buys ?? []) {
      const here = roomOpen(this.sim, buy.room);
      this.priceTags.find((entry) => entry.id === buy.id)?.text.setVisible(here);
      this.buyBoards.get(buy.id)?.setAlpha(here ? 1 : 0.45);
      this.buyGuns.get(buy.id)?.setAlpha(here ? 1 : 0.4);
    }
    for (const crate of arena.grenadeBuys ?? []) {
      const here = roomOpen(this.sim, crate.room);
      this.priceTags.find((entry) => entry.id === crate.id)?.text.setVisible(here);
      this.buyBoards.get(crate.id)?.setAlpha(here ? 1 : 0.45);
    }
  }

  /** The pictures that are tall enough to hide someone go see-through while anyone stands behind them. */
  private updateRoofs(frame: number): void {
    const behind = [this.me.pos, ...this.sim.enemies.map((enemy) => enemy.pos)];
    for (const roof of this.roofs) {
      const { x, y, w } = roof.box;
      const hiding = behind.some((at) => at.x > x - 12 && at.x < x + w + 12 && at.y - 34 > y && at.y + FEET < roof.base + 2);
      const target = hiding ? ROOF_FADE : 1;
      roof.sprite.setAlpha(roof.sprite.alpha + (target - roof.sprite.alpha) * Math.min(1, 10 * frame));
    }
  }

  /** What lies on the ground (blood, the power-ups waiting to be picked up), then what flies and flashes over everything. */
  /** A frag on the ground: olive, spinning while it rolls, and blinking red with its blast ring marked once the fuse is short. */
  private drawGrenades(fx: Phaser.GameObjects.Graphics): void {
    for (const grenade of this.sim.grenades) {
      const { x, y } = grenade.pos;
      const r = GRENADES.radius * 1.5;
      fx.fillStyle(0x000000, 0.3);
      fx.fillEllipse(x, y + r * 0.9, r * 2.2, r * 0.9);
      const warning = grenade.fuse < 0.7;
      const blink = warning && Math.floor(grenade.fuse * 10) % 2 === 0;
      fx.fillStyle(blink ? 0xff5a4a : 0x6f8a3c, 1);
      fx.fillCircle(x, y, r);
      fx.fillStyle(blink ? 0xffb0a0 : 0xa9c76a, 0.9);
      fx.fillCircle(x - r * 0.3, y - r * 0.35, r * 0.4);
      // The lever goes round with it, so a roll reads as a roll.
      fx.lineStyle(2, 0x2a3414, 1);
      fx.lineBetween(x, y, x + Math.cos(grenade.spin) * r * 1.25, y + Math.sin(grenade.spin) * r * 1.25);
      fx.lineStyle(1.5, 0x1a2008, 1);
      fx.strokeCircle(x, y, r);
      if (warning) {
        const closing = 1 - grenade.fuse / 0.7;
        fx.fillStyle(0xff5a4a, 0.06 + 0.1 * closing);
        fx.fillCircle(x, y, GRENADES.blastRadius);
        fx.lineStyle(3, 0xff5a4a, 0.4 + 0.45 * closing);
        fx.strokeCircle(x, y, GRENADES.blastRadius);
      }
    }
  }

  /** Globs in the air, and a line along the aim from every spitter that is rearing back: the cue to step aside. */
  private drawSpits(fx: Phaser.GameObjects.Graphics): void {
    for (const enemy of this.sim.enemies) {
      const wind = enemy.spitWind ?? 0;
      const spit = enemyDef(enemy.defId).spit;
      if (wind <= 0 || !spit) continue;
      const ready = 1 - wind / spit.windup;
      const reach = spit.range;
      const ex = enemy.pos.x + Math.cos(enemy.facing) * reach;
      const ey = enemy.pos.y + Math.sin(enemy.facing) * reach;
      // The lane the glob will fly down, as wide as the glob, with a brighter line down the middle.
      fx.lineStyle(spit.radius * 2.4, 0xb6ff5a, 0.1 + 0.18 * ready);
      fx.lineBetween(enemy.pos.x, enemy.pos.y, ex, ey);
      fx.lineStyle(2.5, 0xd9ff8a, 0.3 + 0.55 * ready);
      fx.lineBetween(enemy.pos.x, enemy.pos.y, ex, ey);
      fx.fillStyle(0xb6ff5a, 0.5);
      fx.fillCircle(enemy.pos.x + Math.cos(enemy.facing) * 14, enemy.pos.y + Math.sin(enemy.facing) * 14, 3 + 5 * ready);
    }
    for (const glob of this.sim.spits) {
      const heading = Math.atan2(glob.vel.y, glob.vel.x);
      fx.fillStyle(0x6fa83a, 0.3);
      fx.fillCircle(glob.pos.x - Math.cos(heading) * 14, glob.pos.y - Math.sin(heading) * 14, glob.radius * 0.9);
      fx.fillCircle(glob.pos.x - Math.cos(heading) * 7, glob.pos.y - Math.sin(heading) * 7, glob.radius * 1.2);
      fx.fillStyle(0xb6ff5a, 0.4);
      fx.fillCircle(glob.pos.x, glob.pos.y, glob.radius * 2.2);
      fx.fillStyle(0xd9ff8a, 1);
      fx.fillCircle(glob.pos.x, glob.pos.y, glob.radius * 1.3);
      fx.lineStyle(2, 0x3f6a14, 1);
      fx.strokeCircle(glob.pos.x, glob.pos.y, glob.radius * 1.3);
    }
  }

  /** A shot in flight: a bolt, or what the mystery box guns throw. */
  private drawShot(fx: Phaser.GameObjects.Graphics, shot: ProjectileState, pellets: boolean): void {
    const speed = Math.hypot(shot.vel.x, shot.vel.y) || 1;
    const ux = shot.vel.x / speed;
    const uy = shot.vel.y / speed;
    switch (shot.shape) {
      case "wave": {
        // A crescent of sound that spreads as it goes.
        const angle = Math.atan2(uy, ux);
        const width = 0.7 + shot.travelled / 500;
        for (const [reach, alpha, thick] of [[24, 0.4, 14], [17, 0.8, 8], [10, 1, 3]] as const) {
          fx.lineStyle(thick, shot.tint, alpha);
          fx.beginPath();
          fx.arc(shot.pos.x - ux * (22 - reach), shot.pos.y - uy * (22 - reach), reach + shot.travelled * 0.04, angle - width, angle + width);
          fx.strokePath();
        }
        return;
      }
      case "beam": {
        // A shot that has only gone a little way is only a little long, so the beam starts at the muzzle.
        const reach = beamReach(shot.travelled);
        const tail = { x: shot.pos.x - ux * reach, y: shot.pos.y - uy * reach };
        fx.lineStyle(26, 0xff6a10, 0.22);
        fx.lineBetween(tail.x, tail.y, shot.pos.x, shot.pos.y);
        fx.lineStyle(15, shot.tint, 1);
        fx.lineBetween(tail.x, tail.y, shot.pos.x, shot.pos.y);
        fx.lineStyle(7, 0xffffff, 1);
        fx.lineBetween(tail.x, tail.y, shot.pos.x, shot.pos.y);
        // A bloom where it leaves the barrel.
        if (shot.travelled < 60) {
          fx.fillStyle(shot.tint, 0.9);
          fx.fillCircle(tail.x, tail.y, 11);
          fx.fillStyle(0xffffff, 1);
          fx.fillCircle(tail.x, tail.y, 6);
        }
        return;
      }
      case "flame":
        // Drawn as pictures by `drawFlames`, since fire is not a shape you can stroke.
        return;
      case "ice": {
        // A shard with a short frosty tail.
        fx.lineStyle(3, shot.tint, 0.5);
        fx.lineBetween(shot.pos.x - ux * 30, shot.pos.y - uy * 30, shot.pos.x, shot.pos.y);
        fx.fillStyle(0xe8fbff, 1);
        fx.fillTriangle(shot.pos.x + ux * 8, shot.pos.y + uy * 8, shot.pos.x - ux * 4 - uy * 4, shot.pos.y - uy * 4 + ux * 4, shot.pos.x - ux * 4 + uy * 4, shot.pos.y - uy * 4 - ux * 4);
        return;
      }
      default:
        this.gunFx.drawTracer(fx, shot.pos, shot.vel, pellets, shot.tint);
    }
  }

  /**
   * The Flamethrower's fire. Each puff in the air is a pixel flame along its heading. It starts small and white-hot
   * and gets bigger, redder and fainter as it goes. The four pictures flip out of step, so the stream flickers.
   */
  private drawFlames(projectiles: readonly ProjectileState[]): void {
    const now = this.time.now / 1000;
    let used = 0;
    const flames: ProjectileState[] = [];
    for (const shot of projectiles) {
      if (shot.shape !== "flame") continue;
      let image = this.flameImages[used];
      if (!image) {
        image = this.add.image(0, 0, "flame-0").setOrigin(0.1, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.effects - 1);
        this.worldLayer.add(image);
        this.flameImages.push(image);
      }
      used += 1;
      const age = Math.min(1, shot.travelled / shot.maxRange);
      const heading = Math.atan2(shot.vel.y, shot.vel.x) + Math.sin(now * 17 + shot.id * 1.7) * 0.14 * age;
      const grow = FLAME_SCALE.from + (FLAME_SCALE.to - FLAME_SCALE.from) * Math.sqrt(age);
      // White-hot, then orange, then a dull red as it dies.
      const tint = age < 0.35 ? 0xffffff : age < 0.65 ? 0xffc890 : 0xd8603c;
      image
        .setTexture(`flame-${(Math.floor(now * FLAME_FLICKER) + shot.id) % 4}`)
        .setPosition(shot.pos.x, shot.pos.y)
        .setRotation(heading)
        .setScale(grow, grow * (shot.id % 2 === 0 ? 1 : -1))
        .setTint(tint)
        .setAlpha(Math.min(1, age / 0.08 + 0.35) * (1 - age) ** 0.7)
        .setVisible(true);
      flames.push(shot);
    }
    for (let n = used; n < this.flameImages.length; n += 1) this.flameImages[n].setVisible(false);
    // A spark leaves the fire about 25 times a second, whatever the frame rate, and smoke comes off the far end.
    this.sparkWait -= this.game.loop.delta / 1000;
    if (this.sparkWait <= 0 && flames.length > 0 && !this.lowQuality && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      const shot = flames[Math.floor(Math.random() * flames.length)];
      this.burst(shot.pos.x, shot.pos.y, 1, shot.travelled / shot.maxRange < 0.6 ? 0xffb040 : 0x6a5a52, 70, 0.4);
      this.sparkWait = 0.04;
    }
  }

  private drawWorld(): void {
    const g = this.world;
    const { projectiles } = this.sim;
    const player = this.me;
    g.clear();

    for (const list of [this.splats, this.drops]) {
      for (const splat of list) {
        const fade = splat.life / splat.max;
        g.fillStyle(splat.color, splat.alpha * Math.min(1, fade * 1.6));
        g.fillCircle(splat.x, splat.y, splat.r);
        g.fillCircle(splat.x + splat.r * 0.7, splat.y - splat.r * 0.3, splat.r * 0.45);
        g.fillCircle(splat.x - splat.r * 0.5, splat.y + splat.r * 0.6, splat.r * 0.35);
      }
    }
    this.bossFx.drawGround(g);
    this.drawPickups(g);
    this.drawFinds(g);

    const fx = this.fx;
    fx.clear();
    this.gunFx.drawDebris(g, fx);
    this.gunFx.drawSmoke(fx);
    // While Insta-Kill lasts a red ring pulses round the player.
    if (this.sim.instaLeft > 0) {
      fx.lineStyle(3, PICKUP_COLORS.instakill, 0.5 + 0.35 * Math.sin(this.time.now / 110) ** 2);
      fx.strokeCircle(player.pos.x, player.pos.y + 6, player.radius + 11);
    }

    const pellets = currentWeapon(this.me).pellets > 1;
    for (const shot of projectiles) this.drawShot(fx, shot, pellets);
    this.drawFlames(projectiles);
    this.drawGrenades(fx);
    this.drawSpits(fx);

    for (const mark of this.hitMarks) {
      // The cross opens as it fades.
      const reach = mark.size * (1.4 - 0.4 * (mark.life / mark.max));
      fx.lineStyle(2, mark.color, Math.min(1, (mark.life / mark.max) * 1.4));
      fx.lineBetween(mark.x - reach, mark.y - reach, mark.x + reach, mark.y + reach);
      fx.lineBetween(mark.x - reach, mark.y + reach, mark.x + reach, mark.y - reach);
    }

    for (const particle of this.particles) {
      fx.fillStyle(particle.color, particle.life / particle.max);
      fx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }

    for (const puddle of this.sim.puddles ?? []) {
      const fade = Math.min(1, puddle.left / 1.5);
      fx.fillStyle(0x6fc23a, 0.3 * fade);
      fx.fillCircle(puddle.pos.x, puddle.pos.y, puddle.radius);
      fx.lineStyle(2, 0xb6ff6a, 0.55 * fade);
      fx.strokeCircle(puddle.pos.x, puddle.pos.y, puddle.radius);
    }
    // A bloater's burst, while it is near enough to matter; a brute's health.
    for (const enemy of this.sim.enemies) {
      const def = enemyDef(enemy.defId);
      const { x, y } = enemy.pos;
      if (def.burst && Math.hypot(x - player.pos.x, y - player.pos.y) < def.burst.radius * 3) {
        fx.lineStyle(2, 0xd2f06a, 0.25 + 0.2 * (0.5 + 0.5 * Math.sin(this.time.now / 220)));
        fx.strokeCircle(x, y, def.burst.radius);
      }
      // The lane a charge will run down, drawn from the moment it winds up so a sidestep is fair.
      if (def.boss && enemy.act?.mode === "windup") {
        const length = def.boss.chargeSpeed * (enemy.act.pounce ? (enemy.act.landIn ?? def.boss.chargeSeconds) : def.boss.chargeSeconds);
        const half = def.radius + 4;
        const dx = Math.cos(enemy.act.heading);
        const dy = Math.sin(enemy.act.heading);
        const ready = 1 - enemy.act.left / def.boss.windup;
        const lane = [
          new Phaser.Geom.Point(x - dy * half, y + dx * half),
          new Phaser.Geom.Point(x + dy * half, y - dx * half),
          new Phaser.Geom.Point(x + dy * half + dx * length, y - dx * half + dy * length),
          new Phaser.Geom.Point(x - dy * half + dx * length, y + dx * half + dy * length),
        ];
        fx.fillStyle(0xff2a1f, 0.28 + 0.3 * ready);
        fx.fillPoints(lane, true);
        fx.lineStyle(2, 0xff6a5a, 0.55 + 0.4 * ready);
        fx.strokePoints(lane, true);
      }
      // Where a pounce will come down, and the ring it makes there.
      if (def.boss?.pounce && enemy.act?.mode === "windup" && enemy.act.pounce) {
        const landIn = enemy.act.landIn ?? def.boss.chargeSeconds;
        const landX = x + Math.cos(enemy.act.heading) * def.boss.chargeSpeed * landIn;
        const landY = y + Math.sin(enemy.act.heading) * def.boss.chargeSpeed * landIn;
        const ready = 1 - enemy.act.left / def.boss.windup;
        const reach = def.boss.pounce.radius * (1 + 0.2 * enemy.act.phase);
        fx.fillStyle(0xff2a1f, 0.12 + 0.2 * ready);
        fx.fillCircle(landX, landY, reach);
        fx.lineStyle(3, 0xff6a5a, 0.5 + 0.4 * ready);
        fx.strokeCircle(landX, landY, reach);
      }
      // The second ring of a quake, drawn with the first so the whole reach shows from the start.
      if (def.boss?.quake && enemy.act?.mode === "slam") {
        const outer = enemy.act.echoOuter ?? def.boss.quake.outer * (1 + 0.2 * enemy.act.phase);
        const soon = enemy.act.echoIn === undefined ? 0.35 : 0.55 + 0.4 * (1 - enemy.act.echoIn / def.boss.quake.echo);
        fx.lineStyle(3, 0xff9a5a, soon);
        fx.strokeCircle(x, y, outer);
      }
      // The ring a slam will fill, drawn from the moment it winds up so stepping out is fair.
      if (def.boss?.slam && enemy.act?.mode === "slam") {
        const radius = enemy.act.slamRadius ?? def.boss.slam.radius;
        // Past 1 once the first ring has landed and a quake is waiting on its echo: the ring stays full, it does not grow.
        const ready = Math.max(0, Math.min(1, 1 - enemy.act.left / def.boss.slam.windup));
        fx.fillStyle(0xff2a1f, 0.2 + 0.28 * ready);
        fx.fillCircle(x, y, radius);
        fx.lineStyle(3, 0xff6a5a, 0.55 + 0.4 * ready);
        fx.strokeCircle(x, y, radius);
        fx.strokeCircle(x, y, radius * ready);
      }
      // A leaper's lane, a brute's ring and a scream's reach, drawn while each is winding up so the answer is fair.
      if (enemy.move?.mode === "wind") {
        if (def.leap) {
          const length = def.leap.speed * def.leap.seconds;
          const half = def.radius + 3;
          const dx = Math.cos(enemy.move.heading);
          const dy = Math.sin(enemy.move.heading);
          const ready = 1 - enemy.move.left / def.leap.windup;
          const lane = [
            new Phaser.Geom.Point(x - dy * half, y + dx * half),
            new Phaser.Geom.Point(x + dy * half, y - dx * half),
            new Phaser.Geom.Point(x + dy * half + dx * length, y - dx * half + dy * length),
            new Phaser.Geom.Point(x - dy * half + dx * length, y + dx * half + dy * length),
          ];
          fx.fillStyle(0xff2a1f, 0.2 + 0.3 * ready);
          fx.fillPoints(lane, true);
          fx.lineStyle(2, 0xff6a5a, 0.5 + 0.4 * ready);
          fx.strokePoints(lane, true);
        } else if (def.stomp) {
          const ready = 1 - enemy.move.left / def.stomp.windup;
          fx.fillStyle(0xff2a1f, 0.18 + 0.28 * ready);
          fx.fillCircle(x, y, def.stomp.radius);
          fx.lineStyle(3, 0xff6a5a, 0.5 + 0.4 * ready);
          fx.strokeCircle(x, y, def.stomp.radius);
          fx.strokeCircle(x, y, def.stomp.radius * ready);
        } else if (def.scream) {
          const ready = 1 - enemy.move.left / def.scream.windup;
          fx.lineStyle(3, 0xe9a8ff, 0.35 + 0.4 * ready);
          fx.strokeCircle(x, y, def.scream.radius * ready);
        }
      }
      // The shield: an arc across the front where its armor counts. Shoot round the side.
      if (def.shield) {
        fx.lineStyle(3, 0xbfe0ff, 0.85);
        fx.beginPath();
        fx.arc(x, y, def.radius + 5, enemy.facing - def.shield.arc, enemy.facing + def.shield.arc);
        fx.strokePath();
      }
      if (def.boss) continue;
      if ((def.id === "armored" || def.id === "brute" || enemy.maxHealth >= 900) && enemy.health < enemy.maxHealth) {
        const w = def.radius * 2.4;
        const top = y - def.radius - 34;
        fx.fillStyle(0x000000, 0.7);
        fx.fillRect(x - w / 2 - 1, top, w + 2, 6);
        fx.fillStyle(0xff6b6b, 1);
        fx.fillRect(x - w / 2, top + 1, w * (enemy.health / enemy.maxHealth), 4);
      }
    }
    this.bossFx.drawOver(fx, this.sim.enemies, enemyDef);
    this.personFx.drawOver(fx, this.sim.enemies, enemyDef, this.sim.players);
    this.drawTeam(fx);
  }

  /** The power-ups on the ground, each in its own colour with a ring for how long it has left. */
  /** The night: a sheet over the screen with a soft hole for every light: the player's, the lamps still on, and a glow on everything there is to use. */
  private drawNight(): void {
    const { arena } = this.sim;
    const player = this.me;
    const { width, height } = this.layoutNow;
    const now = this.time.now;
    const ctx = this.night.getContext();
    const w = this.night.width;
    const h = this.night.height;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = `rgba(${NIGHT.color}, ${NIGHT.alpha})`;
    ctx.fillRect(0, 0, w, h);
    const pool = (x: number, y: number, radius: number, color: string, peak: number): void => {
      const at = this.worldToScreen(x, y);
      const reach = radius * this.zoom;
      if (at.x + reach < 0 || at.y + reach < 0 || at.x - reach > width || at.y - reach > height) return;
      const cx = at.x * NIGHT.scale;
      const cy = at.y * NIGHT.scale;
      const r = reach * NIGHT.scale;
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      gradient.addColorStop(0, `rgba(${color}, ${peak})`);
      gradient.addColorStop(0.3, `rgba(${color}, ${peak * 0.8})`);
      gradient.addColorStop(0.65, `rgba(${color}, ${peak * 0.32})`);
      gradient.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    const open = (room: string): boolean => roomOpen(this.sim, room);
    const lamps = (arena.lamps ?? []).map((lamp) => ({
      ...lamp,
      // A lamp on its last legs: mostly steady, now and then it drops.
      r: lamp.r * (lamp.flicker && Math.sin(now / 37 + lamp.x) + Math.sin(now / 91 + lamp.y) > 1.7 ? 0.55 : 1),
    }));
    const glows: { x: number; y: number; r: number }[] = [];
    for (const barricade of arena.barricades ?? []) {
      if (!open(barricade.room)) continue;
      const centre = rectCentre(barricade.rect);
      glows.push({ x: centre.x, y: centre.y, r: GLOW.window });
    }
    for (const buy of arena.buys ?? []) if (open(buy.room)) glows.push({ x: buy.face.x, y: buy.face.y + 20, r: GLOW.machine });
    for (const machine of [...(arena.perks ?? []), ...(arena.packs ?? [])]) if (open(machine.room)) glows.push({ x: machine.face.x, y: machine.face.y + 20, r: GLOW.machine });
    if (arena.egg && open(arena.egg.generator.room)) glows.push({ x: arena.egg.generator.face.x, y: arena.egg.generator.face.y + 20, r: this.sim.egg.stage === "lockdown" ? GLOW.machine * 2 : GLOW.machine });
    if (arena.egg?.exit && this.sim.egg.stage === "done" && open(arena.egg.exit.room)) glows.push({ x: arena.egg.exit.pos.x, y: arena.egg.exit.pos.y - 30, r: GLOW.machine * 1.8 });
    for (const log of arena.logs ?? []) if (open(log.room) && !this.sim.logs.includes(log.id)) glows.push({ x: log.pos.x, y: log.pos.y, r: GLOW.note });
    for (const fuse of arena.egg?.fuses ?? []) if (open(fuse.room) && !this.sim.egg.fuses.includes(fuse.id) && !fuseGuarded(this.sim, fuse.id)) glows.push({ x: fuse.pos.x, y: fuse.pos.y, r: GLOW.fuse });
    for (const pickup of this.sim.pickups) glows.push({ x: pickup.pos.x, y: pickup.pos.y, r: GLOW.pickup + PICKUPS.radius });
    // A spitter rearing back glows green, so a shot from the dark can be seen coming; a glob in flight glows too, and a frag with a lit fuse.
    for (const enemy of this.sim.enemies) if ((enemy.spitWind ?? 0) > 0) glows.push({ x: enemy.pos.x, y: enemy.pos.y, r: 90 });
    for (const glob of this.sim.spits) glows.push({ x: glob.pos.x, y: glob.pos.y, r: 46 });
    for (const grenade of this.sim.grenades) glows.push({ x: grenade.pos.x, y: grenade.pos.y, r: 60 });

    // Cut every light out of the sheet, then lay a little warm colour back over the lamps.
    ctx.globalCompositeOperation = "destination-out";
    pool(player.pos.x, player.pos.y, NIGHT.playerLight * (1 + 0.015 * Math.sin(now / 410)), "0, 0, 0", 1);
    const flash = this.gunFx.flashAt();
    if (flash && this.sim.status === "playing") pool(flash.x, flash.y, NIGHT.muzzleLight, "0, 0, 0", 1);
    for (const lamp of lamps) pool(lamp.x, lamp.y, lamp.r, "0, 0, 0", 1);
    for (const glow of glows) pool(glow.x, glow.y, glow.r, "0, 0, 0", 1);
    // Every zombie wakes a faint patch of the night round itself, so one on screen but past the player's light still shows as a shape.
    for (const enemy of this.sim.enemies) {
      if (enemy.health > 0 && !isSleepingGuardian(enemy)) pool(enemy.pos.x, enemy.pos.y, NIGHT.zombieLight, "0, 0, 0", NIGHT.zombiePeak);
    }
    ctx.globalCompositeOperation = "source-over";
    for (const lamp of lamps) pool(lamp.x, lamp.y, lamp.r * 0.8, NIGHT.warm, 0.16);
    this.night.refresh();
  }

  /** Notes lying about and the fuses still to be found: a small paper or a fuse, with a soft glow while there is something to take. */
  private drawFinds(g: Phaser.GameObjects.Graphics): void {
    const { arena, logs, egg } = this.sim;
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 300);
    for (const log of arena.logs ?? []) {
      const read = logs.includes(log.id);
      const { x, y } = log.pos;
      if (!read) {
        g.fillStyle(0xfff2c2, 0.1 + 0.1 * pulse);
        g.fillCircle(x, y, 26);
      }
      g.fillStyle(read ? 0xb9b39a : 0xf3ecd4, 1);
      g.fillRect(x - 7, y - 9, 14, 18);
      g.lineStyle(1, 0x3b3626, 1);
      g.strokeRect(x - 7, y - 9, 14, 18);
      g.lineStyle(1, 0x6b6450, 1);
      for (const dy of [-4, 0, 4]) g.lineBetween(x - 4, y + dy, x + 4, y + dy);
    }
    for (const fuse of arena.egg?.fuses ?? []) {
      if (egg.fuses.includes(fuse.id) || fuseGuarded(this.sim, fuse.id)) continue;
      const { x, y } = fuse.pos;
      g.fillStyle(0xffe066, 0.12 + 0.14 * pulse);
      g.fillCircle(x, y, 30);
      g.fillStyle(0xd8d8d8, 1);
      g.fillRoundedRect(x - 4, y - 9, 8, 18, 2);
      g.fillStyle(0xffe066, 1);
      g.fillRect(x - 4, y - 9, 8, 4);
      g.fillRect(x - 4, y + 5, 8, 4);
      g.lineStyle(1, 0x2a2a2a, 1);
      g.strokeRoundedRect(x - 4, y - 9, 8, 18, 2);
    }
  }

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
    const { enemies } = this.sim;
    const player = this.me;
    const shadows = this.shadowGfx;
    shadows.clear();
    shadows.fillStyle(0x000000, 0.3);

    for (const player of this.sim.players) this.drawRig(this.rigFor(player.id), player, player.id === this.localPlayer);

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
      const def = enemyDef(enemy.defId);
      const moving = step > 0.05 && !enemy.breaching;
      // A hit squashes it for a moment, and the bosses shrug it off.
      const squash = def.boss ? { x: 1, y: 1 } : hitSquash(enemy.hurt, ENEMY_HURT_FLASH);
      const pose = this.bossFx.poseFor(enemy, def);
      const look = blend(this.personFx.zombieLook(enemy, def, sprite.walked, moving, (nearestPlayer(this.sim, enemy.pos) ?? player).pos), { x: pose.x, y: pose.y, dx: pose.dx, dy: pose.dy, tilt: 0, alpha: 1 });
      sprite.body
        .setFrame(frameFor(facingFor(enemy.facing), sprite.walked, moving))
        .setPosition(enemy.pos.x + look.dx, enemy.pos.y + look.dy)
        .setScale(scale * squash.x * look.x, scale * squash.y * look.y)
        .setRotation(look.tilt)
        .setAlpha(look.alpha)
        .setDepth(enemy.pos.y + FEET * (scale / PEOPLE_SCALE));
      const strikeTint = this.personFx.strikeTint(enemy, def);
      if (enemy.hurt > 0) sprite.body.setTintFill(0xffffff);
      else if ((enemy.frozen ?? 0) > 0) sprite.body.setTint(0x9fe0ff);
      else if ((enemy.burning ?? 0) > 0) sprite.body.setTint(Math.sin(this.time.now / 60 + enemy.id) > 0 ? 0xff8a3a : 0xffc060);
      else if (strikeTint !== null) sprite.body.setTint(strikeTint);
      else if (enemy.act?.mode === "windup") sprite.body.setTint(Math.sin(this.time.now / 45) > 0 ? 0xff3b30 : 0xffd0c8);
      else if (enemy.act?.mode === "roar") sprite.body.setTint(0xffa07a);
      else if (enemy.act?.mode === "dormant") sprite.body.setTint(0x6a4a48);
      else if (enemy.defId === "butcher") sprite.body.setTint(enemy.act && enemy.act.phase >= 1 ? 0xffa070 : 0xe0b070);
      else if (enemy.defId === "drover") sprite.body.setTint(enemy.act && enemy.act.phase >= 1 ? 0xff9a8a : 0x9fc8ff);
      else if (enemy.defId === "mayor") sprite.body.setTint(enemy.act && enemy.act.phase >= 2 ? 0xff7ae0 : enemy.act && enemy.act.phase === 1 ? 0xd88aff : 0xb98cff);
      else if (enemy.defId === "foreman") sprite.body.setTint(enemy.act && enemy.act.phase >= 2 ? 0xff4a3a : enemy.act && enemy.act.phase === 1 ? 0xff6050 : 0xff7a66);
      else if (enemy.move?.mode === "wind") sprite.body.setTint(Math.sin(this.time.now / 45) > 0 ? 0xff3b30 : 0xffd0c8);
      else if ((enemy.haste ?? 0) > 0) sprite.body.setTint(0xffe27a);
      else if (enemy.defId === "leaper") sprite.body.setTint(0xffb870);
      else if (enemy.defId === "brute") sprite.body.setTint(0xc9a6a0);
      else if (enemy.defId === "shielder") sprite.body.setTint(0x9fb4d8);
      else if (enemy.defId === "screamer") sprite.body.setTint(0xe9a8ff);
      else if (enemy.defId === "rotter") sprite.body.setTint(0x8cd45a);
      else if (enemy.defId === "bloater") sprite.body.setTint(0xe2ffb4);
      else if (enemy.defId === "spitter") sprite.body.setTint((enemy.spitWind ?? 0) > 0 && Math.sin(this.time.now / 50) > 0 ? 0xf6ff8c : 0x9dffb8);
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

  /** The picture of one player, made the first time it is needed. */
  private rigFor(id: number): Rig {
    const found = this.rigs.get(id);
    if (found) return found;
    const sprite = this.add.image(0, 0, `sheet-${SURVIVOR}`, 0).setOrigin(BODY_ORIGIN.x, BODY_ORIGIN.y);
    const gun = this.add.image(0, 0, "gun-pistol");
    const head = this.add.image(0, 0, `sheet-${SURVIVOR}`, 0).setOrigin(BODY_ORIGIN.x, BODY_ORIGIN.y).setVisible(false);
    const tag = this.add
      .text(0, 0, "", { fontFamily: HUD_FONT, fontStyle: HUD_WEIGHT, fontSize: "11px", align: "center", color: TEAM_COLORS[id % TEAM_COLORS.length], stroke: INK.stroke, strokeThickness: 3 })
      .setOrigin(0.5, 1)
      .setDepth(9000);
    this.worldLayer.add([sprite, gun, head, tag]);
    const rig: Rig = { sprite, gun, arms: new PlayerArms(this, this.worldLayer), head, tag, strideAt: null, walked: 0, lastWeapon: this.sim.players[id]?.weaponIndex ?? 0, swapAt: -1e9 };
    this.rigs.set(id, rig);
    return rig;
  }

  /** Puts one player's body, gun and arms where they are. A player who is down lies flat; one who has bled out is not there. */
  private drawRig(rig: Rig, player: PlayerState, local: boolean): void {
    const shadows = this.shadowGfx;
    if (player.out) {
      for (const part of [rig.sprite, rig.gun, rig.head, rig.tag]) part.setVisible(false);
      rig.arms.setVisible(false);
      rig.strideAt = null;
      return;
    }
    const down = isDown(player);
    rig.sprite.setVisible(true);
    rig.arms.setVisible(!down);

    const stepX = rig.strideAt ? player.pos.x - rig.strideAt.x : 0;
    const stepY = rig.strideAt ? player.pos.y - rig.strideAt.y : 0;
    const moved = Math.hypot(stepX, stepY);
    rig.strideAt = { x: player.pos.x, y: player.pos.y };
    const walkedBefore = rig.walked;
    rig.walked += moved;
    // Dust off a boot on each step.
    if (!down && moved > 0.2 && stridesCrossed(walkedBefore, rig.walked, STRIDE_PER_FRAME) > 0) this.personFx.footDust({ x: player.pos.x, y: player.pos.y + FEET - 2 }, Math.atan2(stepY, stepX));
    const look = this.personFx.playerLook(player, rig.walked, local);
    const depth = player.pos.y + FEET;
    // Flat on the ground, face up, head toward the way they were looking.
    const lying = (Math.cos(player.aim) >= 0 ? -1 : 1) * (Math.PI / 2);
    rig.sprite
      .setFrame(frameFor(facingFor(player.aim), rig.walked, player.moving && !down))
      .setPosition(player.pos.x + (down ? 0 : look.dx), player.pos.y + (down ? 0 : look.dy))
      .setScale(PEOPLE_SCALE * (down ? 1 : look.x), PEOPLE_SCALE * (down ? 1 : look.y))
      .setRotation(down ? lying : look.tilt)
      .setAlpha(down ? 0.85 : 1)
      .setDepth(down ? player.pos.y : depth);
    if (player.hurt > 0) rig.sprite.setTintFill(0xff8080);
    else if (down) rig.sprite.setTint(0x8c8ca0);
    else rig.sprite.clearTint();
    // Facing away, the head is drawn again over the arms.
    const headOver = !down && gunHidden(player.aim);
    rig.head.setVisible(headOver);
    if (headOver) {
      rig.head
        .setFrame(rig.sprite.frame.name)
        .setCrop(0, 0, FRAME, HEAD_ROWS)
        .setPosition(rig.sprite.x, rig.sprite.y)
        .setScale(rig.sprite.scaleX, rig.sprite.scaleY)
        .setRotation(rig.sprite.rotation)
        .setDepth(depth + 0.4);
      if (player.hurt > 0) rig.head.setTintFill(0xff8080);
      else rig.head.clearTint();
    }
    shadows.fillEllipse(player.pos.x, player.pos.y + FEET - 2, down ? 44 : 30, 11);

    // The name over a teammate's head, and over anyone who is down: that is where help is wanted.
    const label = local && !down ? "" : `${this.net?.names[player.id] ?? `Player ${player.id + 1}`}${down ? `\nDOWN ${Math.ceil(player.bleedLeft)}` : ""}`;
    rig.tag.setVisible(label !== "").setText(label).setPosition(player.pos.x, player.pos.y - (down ? 24 : 64));

    if (player.weaponIndex !== rig.lastWeapon) {
      rig.lastWeapon = player.weaponIndex;
      rig.swapAt = this.time.now;
    }
    if (down) {
      rig.gun.setVisible(false);
      return;
    }
    const weapon = currentWeapon(player);
    const gunId = GUN_ART[weapon.id] ? weapon.id : "smg";
    const art = GUN_ART[gunId];
    const pose = holdPose({ weaponId: gunId, sinceShot: player.sinceShot, reloadLeft: player.reloadLeft, reloadDuration: weapon.reloadDuration, sinceSwap: (this.time.now - rig.swapAt) / 1000 });
    // The hand moves with the pose: pulled back along the aim by a kick, lowered by a reload.
    const knifeOut = player.meleeSwing > 0;
    const { hand, rotation, arms } = holdAt(player.aim, gunId, pose, knifeOut);
    const shown = gunProjection(rotation);
    rig.gun
      .setTexture(`gun-${gunId}`)
      .setOrigin(art.grip.x / art.w, art.grip.y / art.h)
      .setPosition(player.pos.x + look.dx + hand.x, player.pos.y + look.dy + hand.y)
      .setRotation(shown.angle)
      .setScale(GUN_SCALE * shown.length, GUN_SCALE)
      .setFlipY(Math.cos(player.aim) < 0)
      .setDepth(gunHidden(player.aim) ? depth - 0.3 : depth + 0.5);
    const gunTint = weapon.look.tint;
    if (local) this.gunFx.place({ x: player.pos.x + look.dx + hand.x, y: player.pos.y + look.dy + hand.y }, rotation, Math.cos(player.aim) < 0, gunId);
    if (player.hurt > 0) rig.gun.setTintFill(0xff8080);
    else if (gunTint !== null) rig.gun.setTint(gunTint);
    else rig.gun.clearTint();
    rig.arms.place(arms, { x: player.pos.x + look.dx, y: player.pos.y + look.dy }, depth, player.hurt > 0);
    // The gun is put away for the length of a knife swing, which is drawn in its place.
    rig.gun.setVisible(!knifeOut);
  }

  /** A ring in each player's colour under their feet, a small health bar over a teammate, and how long a downed player has and how far a revive has got. */
  private drawTeam(fx: Phaser.GameObjects.Graphics): void {
    const { players } = this.sim;
    if (players.length < 2) return;
    for (const player of players) {
      if (player.out) continue;
      const color = Phaser.Display.Color.HexStringToColor(TEAM_COLORS[player.id % TEAM_COLORS.length]).color;
      const down = isDown(player);
      fx.lineStyle(2, color, down ? 0.9 : 0.55);
      fx.strokeEllipse(player.pos.x, player.pos.y + FEET - 2, down ? 52 : 36, down ? 20 : 14);
      if (down) {
        const w = 40;
        const x = player.pos.x - w / 2;
        const y = player.pos.y + FEET + 8;
        fx.fillStyle(0x000000, 0.7);
        fx.fillRect(x - 1, y - 1, w + 2, 12);
        // Red is the time left before they bleed out; green over it is how far the revive has got.
        fx.fillStyle(0xd33a3a, 1);
        fx.fillRect(x, y, w * Math.max(0, Math.min(1, player.bleedLeft / REVIVE.bleedSeconds)), 4);
        if (player.revive > 0) {
          fx.fillStyle(0x7dff3c, 1);
          fx.fillRect(x, y + 5, w * Math.max(0, Math.min(1, player.revive / REVIVE.seconds)), 4);
        }
      } else if (player.id !== this.localPlayer) {
        const w = 30;
        fx.fillStyle(0x000000, 0.7);
        fx.fillRect(player.pos.x - w / 2 - 1, player.pos.y - 59, w + 2, 6);
        fx.fillStyle(0x7dff3c, 1);
        fx.fillRect(player.pos.x - w / 2, player.pos.y - 58, w * Math.max(0, Math.min(1, player.health / player.maxHealth)), 4);
      }
    }
  }

  private currentGunId(): string {
    return currentWeapon(this.me).id;
  }

  /** Where the HUD sits, from the screen's size and safe area. The text is placed from the same boxes the bars are drawn in. */
  private hudBoxes(): {
    bar: { x: number; y: number; w: number; h: number };
    gun: { x: number; y: number };
    round: { x: number; y: number; w: number; h: number };
    badge: { x: number; y: number; r: number };
  } {
    const { u, width, insets } = this.layoutNow;
    const bar = { x: insets.left + 12 * u, y: insets.top + 8 * u, w: 150 * u, h: 13 * u };
    const right = width - insets.right - 46 * u;
    const round = { x: right - 128 * u, y: insets.top + 6 * u, w: 128 * u, h: 36 * u };
    return { bar, gun: { x: bar.x, y: bar.y + bar.h + 6 * u }, round, badge: { x: round.x + 17 * u, y: round.y + round.h / 2, r: 16 * u } };
  }

  private drawHud(): void {
    const g = this.hud;
    const { status, wave } = this.sim;
    const player = this.me;
    const weapon = currentWeapon(this.me);
    const { u, width, height, insets, buttons } = this.layoutNow;
    const box = this.hudBoxes();
    g.clear();

    // Health, with the gun in hand under it. No card behind them: the map shows through.
    const ratio = Math.max(0, player.health / player.maxHealth);
    drawGlossBar(g, box.bar.x, box.bar.y, box.bar.w, box.bar.h, ratio, healthTone(ratio), u);
    this.healthText.setText(`HP ${Math.ceil(player.health)}`);

    const ammo = player.ammo[player.weaponIndex];
    const reserve = player.reserve[player.weaponIndex];
    const gunId = this.currentGunId();
    const art = GUN_ART[gunId];
    this.hudGun.setTexture(`gun-${gunId}`).setScale(Math.min((30 * u) / (art?.w ?? 30), (16 * u) / (art?.h ?? 12)));
    // A gun with no reload shows its charge, and says so while it cools.
    const charged = weapon.trait?.cooldown !== undefined;
    const empty = charged ? player.reloadLeft > 0 : ammo <= 0 && reserve <= 0;
    const ammoShown = charged ? `${Math.round((Math.max(0, ammo) / weapon.magazineSize) * 100)}` : String(ammo);
    const reserveShown = charged ? (empty ? "COOLING" : "% CHARGE") : empty ? "NO AMMO" : `/ ${reserve}`;
    this.ammoText.setText(ammoShown).setColor(empty ? INK.hot : COLORS.hud).setAlpha(player.reloadLeft > 0 ? 0.45 : 1);
    this.reserveText.setText(reserveShown).setColor(empty ? INK.hot : INK.muted).setPosition(this.ammoText.x + this.ammoText.width + 4 * u, this.ammoText.y + 2 * u);
    // Frags in the pack, one dot each.
    const pipX = this.reserveText.x + this.reserveText.width + 14 * u;
    for (let n = 0; n < GRENADES.carry; n += 1) {
      const have = n < player.grenades;
      g.fillStyle(have ? 0xcfe3a8 : 0xffffff, have ? 0.95 : 0.18);
      g.fillCircle(pipX + n * 8 * u, box.gun.y + 11 * u, 2.8 * u);
    }
    if (player.reloadLeft > 0) {
      const progress = 1 - player.reloadLeft / weapon.reloadDuration;
      drawGlossBar(g, box.bar.x, box.gun.y + 25 * u, box.bar.w, 4 * u, progress, { light: 0xfff3a0, mid: 0xffe066, deep: 0xd9a441 }, u);
    } else if (charged && ammo < weapon.magazineSize) {
      drawGlossBar(g, box.bar.x, box.gun.y + 25 * u, box.bar.w, 4 * u, Math.max(0, ammo) / weapon.magazineSize, { light: 0xfff0d0, mid: 0xff9a2a, deep: 0xd05a10 }, u);
    }

    // Power-ups running, then the other state worth a line, in coloured type under the gun.
    const boss = status === "playing" ? this.sim.enemies.find((enemy) => enemyDef(enemy.defId).boss && enemy.act?.mode !== "dormant") : undefined;
    const sleeping = this.sim.enemies.some((enemy) => enemy.guard === undefined && enemy.act?.mode === "dormant");
    const parts: string[] = [];
    if (this.sim.instaLeft > 0) parts.push(`INSTA-KILL ${Math.ceil(this.sim.instaLeft)}s`);
    if (this.sim.doubleLeft > 0) parts.push(`DOUBLE POINTS ${Math.ceil(this.sim.doubleLeft)}s`);
    if (this.sim.egg.stage === "lockdown") parts.push(`LOCKDOWN ${Math.ceil(this.sim.egg.left)}s`);
    else if (this.sim.egg.stage === "boss" && sleeping) parts.push("THE FOREMAN WAITS IN THE EAST YARD");
    else if (this.sim.egg.stage === "boss" && !boss) parts.push("SOMETHING IS COMING");
    else if (this.sim.egg.stage === "done" && this.sim.arena.egg?.exit) parts.push("THE BUS IS RUNNING");
    else if (this.sim.egg.fuses.length > 0 && this.sim.egg.stage === "hunting") {
      const total = this.sim.arena.egg?.fuses.length ?? 0;
      parts.push(this.sim.egg.fuses.length >= total ? "ALL FUSES FOUND: START THE GENERATOR" : `FUSES ${this.sim.egg.fuses.length}/${total}`);
    }
    if (this.sim.logs.length > 0) parts.push(`NOTES ${this.sim.logs.length}/${this.sim.arena.logs?.length ?? 0}`);
    if (player.perks.length > 0) parts.push(player.perks.map((id) => PERKS[id].name.toUpperCase()).join(" · "));
    if (this.hint.left > 0) parts.push(this.hint.text);
    if (this.showFps) parts.push(`${Math.round(this.game.loop.actualFps)} fps${this.lowQuality ? " low" : ""}`);
    this.statusText.setText(parts.join("  ·  "));
    const alarm = this.hint.left > 0 && this.hint.text === "NOT ENOUGH POINTS" ? true : this.sim.egg.stage === "lockdown" || this.sim.instaLeft > 0;
    this.statusText.setColor(alarm ? INK.hot : this.sim.doubleLeft > 0 ? "#ffe066" : INK.slime);

    // The round, the points and the zombies still to come, top right beside the pause button.
    drawBadge(g, box.badge.x, box.badge.y, box.badge.r, u);
    const number = Math.max(1, wave.number);
    this.roundText.setText(String(number)).setFontSize(Math.round((number > 99 ? 11 : number > 9 ? 15 : 18) * u));
    g.fillStyle(GOLD, 1);
    g.fillCircle(box.round.x + 45 * u, box.round.y + 10 * u, 5 * u);
    g.fillStyle(0xb8862b, 1);
    g.fillCircle(box.round.x + 45 * u, box.round.y + 10 * u, 2.2 * u);
    this.pointsText.setText(String(this.me.points));
    const left = wave.queue.length + this.sim.enemies.filter((enemy) => enemy.act?.mode !== "dormant").length;
    this.leftText.setText(left === 0 && wave.breakLeft > 0 ? `Next in ${Math.ceil(wave.breakLeft)}s` : `${left} left`);

    // The boss: its name and a wide bar across the top while it is up.
    if (boss) {
      const barWidth = Math.min(width * 0.3, 260 * u);
      const x = width / 2 - barWidth / 2;
      const y = insets.top + 50 * u;
      const tone = boss.act?.mode === "windup" ? { light: 0xff8a7a, mid: 0xff3b30, deep: 0xa81616 } : HOT;
      drawGlossBar(g, x, y, barWidth, 10 * u, Math.max(0, boss.health / boss.maxHealth), tone, u);
      this.bossText.setText(enemyDef(boss.defId).boss?.title ?? "").setColor(INK.hot).setVisible(true);
    } else this.bossText.setVisible(false);

    // A note being read: its title and words on a dark panel.
    if (this.reading.left > 0 && status === "playing") {
      const fade = Math.min(1, this.reading.left);
      this.logText.setText(`${this.reading.title.toUpperCase()}\n\n${this.reading.text}`).setVisible(true).setAlpha(fade);
      const b = this.logText.getBounds();
      g.fillStyle(PLUM.panel, 0.9 * fade);
      g.fillRoundedRect(b.x - 14 * u, b.y - 10 * u, b.width + 28 * u, b.height + 20 * u, 12 * u);
      g.lineStyle(1.5 * u, SLIME.glow, 0.7 * fade);
      g.strokeRoundedRect(b.x - 14 * u, b.y - 10 * u, b.width + 28 * u, b.height + 20 * u, 12 * u);
      // An X in the corner: tapping the note anywhere closes it.
      const cx = b.x + b.width;
      const cy = b.y - 10 * u + 14 * u;
      g.fillStyle(HOT.mid, 0.95 * fade);
      g.fillCircle(cx, cy, 11 * u);
      g.lineStyle(2.5 * u, 0xffffff, fade);
      g.lineBetween(cx - 5 * u, cy - 5 * u, cx + 5 * u, cy + 5 * u);
      g.lineBetween(cx + 5 * u, cy - 5 * u, cx - 5 * u, cy + 5 * u);
      this.noteBox = new Phaser.Geom.Rectangle(b.x - 14 * u, b.y - 10 * u, b.width + 28 * u, b.height + 20 * u);
    } else {
      this.logText.setVisible(false);
      this.noteBox = null;
    }

    // The prompt for whatever the use control would do, low and in the middle where a thumb is not.
    this.drawPrompt();

    // Banner: wave starts flash briefly; pause and the end of a run get a card.
    const ended = status !== "playing";
    const card = ended || this.manualPause;
    let title = "";
    let body = "";
    this.pauseButtons = [];
    for (const label of this.pauseLabels) label.setVisible(false);
    const found = this.manualPause ? collectedLogs(this.sim) : [];
    const openNote = this.pauseView === "note" ? found.find((entry) => entry.id === this.pauseNoteId) : undefined;
    if (this.manualPause && this.pauseView === "note" && !openNote) this.pauseView = "list";
    if (this.manualPause) {
      if (openNote) title = openNote.title.toUpperCase();
      else if (this.pauseView === "list") title = "NOTES";
      else {
        title = "PAUSED";
        body = `${this.touch ? "Tap" : "Press P or click"} to resume`;
      }
    } else if (ended) {
      const record = `${this.result?.newBest ? "NEW BEST ROUND!\n" : this.result?.newBestScore ? "NEW BEST SCORE!\n" : ""}`;
      const again = this.net ? "" : this.touch ? "Tap" : "Press R or click";
      const retry = this.net ? "Exit to leave the party" : `${again} to try again`;
      const repeat = this.net ? "Exit to leave the party" : `${again} to go again`;
      const shown = this.runMedals.slice(0, 3).join(", ");
      const medals = this.runMedals.length > 0 ? `Medals: ${shown}${this.runMedals.length > 3 ? ` +${this.runMedals.length - 3} more` : ""}\n` : "";
      if (status === "won") {
        title = "YOU GOT OUT";
        body = `${record}The bus pulls away and the valley goes quiet.\nRound ${wave.number}  ·  ${this.sim.score} pts  ·  ${this.sim.kills} down\n${Math.round(accuracy(this.sim) * 100)}% accuracy\n${medals}Escapes: ${this.progress.escapes}  ·  Best: round ${this.progress.bestWave}  ·  ${this.progress.bestScore} pts\n${repeat}`;
      } else {
        title = `YOU SURVIVED ${Math.max(0, wave.number - 1)} ROUND${wave.number === 2 ? "" : "S"}`;
        body = `${record}Round ${wave.number}  ·  ${this.sim.score} pts  ·  ${this.sim.kills} down\n${Math.round(accuracy(this.sim) * 100)}% accuracy\n${medals}Best: round ${this.progress.bestWave}  ·  ${this.progress.bestScore} pts\n${retry}`;
      }
    } else if (this.banner.left > 0) {
      title = this.banner.text;
    }
    const titleSize = card ? (this.manualPause ? (this.pauseView === "menu" ? 34 : 24) : 30) : this.banner.size ?? 28;
    this.bannerText
      .setText(title)
      .setColor(titleSize <= 20 && !card ? INK.pale : INK.slime)
      .setFontSize(Math.round(titleSize * u))
      .setStroke(titleSize <= 20 && !card ? INK.stroke : INK.slimeDark, Math.round(titleSize * 0.22 * u))
      .setAlpha(card ? 1 : Math.min(1, this.banner.left * 2));
    if (card) {
      g.fillStyle(0x000000, 0.5);
      g.fillRect(0, 0, width, height);
      if (this.manualPause && this.pauseView !== "menu") {
        this.drawPauseNotes(g, found, openNote);
      } else {
        this.bannerBody.setText(body).setFontSize(Math.round(15 * u)).setStroke(INK.stroke, Math.round(3 * u)).setVisible(true);
        const tb = this.bannerText.getBounds();
        const bb = this.bannerBody.getBounds();
        const gap = 6 * u;
        const pill = this.manualPause && this.sim.logs.length > 0 ? PAUSE_ROW * u + 10 * u : 0;
        const total = tb.height + gap + bb.height + pill;
        const top = height / 2 - total / 2;
        this.bannerText.setOrigin(0.5, 0).setPosition(width / 2, top);
        this.bannerBody.setPosition(width / 2, top + tb.height + gap);
        const w = Math.max(tb.width, bb.width, pill > 0 ? 190 * u : 0) + 56 * u;
        drawPanel(g, width / 2 - w / 2, top - 20 * u, w, total + 40 * u, 18 * u, u, SLIME.glow, 0.94);
        if (pill > 0) this.pauseButton(g, 0, "notes", `NOTES (${this.sim.logs.length})`, width / 2 - 95 * u, top + total - PAUSE_ROW * u, 190 * u, PAUSE_ROW * u);
      }
    } else {
      this.bannerBody.setVisible(false);
      this.bannerText.setOrigin(0.5).setPosition(width / 2, height * 0.3);
    }
    for (const label of this.compassLabels) label.setVisible(false);
    if (status === "playing" && !this.manualPause) this.drawCompass(g);
    if (status === "playing" && !this.manualPause && !this.net) {
      const p = this.layoutNow.pauseHome;
      g.fillStyle(0xffffff, 0.7);
      g.fillRoundedRect(p.x - 6 * u, p.y - 7 * u, 4 * u, 14 * u, 1.5 * u);
      g.fillRoundedRect(p.x + 2 * u, p.y - 7 * u, 4 * u, 14 * u, 1.5 * u);
    }

    this.drawVignette(g);
    this.drawPointers(g);

    // Touch controls.
    const playing = status === "playing";
    const showControls = this.touch && playing;
    for (const label of Object.values(this.buttonLabels)) label.setVisible(false);
    this.swapIcon.setVisible(false);
    if (!showControls) return;

    this.drawPad(g, this.layoutNow.moveHome, this.moveStick);
    this.drawTouch(g);

    // Buttons are soft glass discs with a picture on them: no rings, no words.
    const disc = (at: Point, radius: number, lit: boolean): void => {
      g.fillStyle(0xffffff, lit ? 0.3 : 0.13);
      g.fillCircle(at.x, at.y, radius);
    };
    const canSwap = this.me.weaponIds.length > 1;
    if (canSwap) {
      const at = buttons.swap;
      disc(at, BUTTON_DRAW_RADIUS * u, false);
      const art = GUN_ART[this.currentGunId()];
      this.swapIcon
        .setTexture(`gun-${this.currentGunId()}`)
        .setScale(Math.min((22 * u) / (art?.w ?? 30), (12 * u) / (art?.h ?? 12)))
        .setPosition(at.x, at.y)
        .setAlpha(0.95)
        .setVisible(true);
    }
    // Knife: a blade over a short grip.
    const k = buttons.melee;
    disc(k, BUTTON_DRAW_RADIUS * u, false);
    g.fillStyle(0xe9f3d8, 0.95);
    g.fillTriangle(k.x - 7 * u, k.y + 3 * u, k.x + 8 * u, k.y - 8 * u, k.x + 3 * u, k.y + 4 * u);
    g.fillStyle(SLIME.mid, 0.95);
    g.fillRoundedRect(k.x - 9 * u, k.y + 2 * u, 7 * u, 4 * u, 1.5 * u);
    // Grenade: a round body with a lever and a pin, and how many are left in the corner.
    const gr = buttons.grenade;
    const haveGrenade = this.me.grenades > 0;
    disc(gr, BUTTON_DRAW_RADIUS * u, false);
    g.fillStyle(0xcfe3a8, haveGrenade ? 0.95 : 0.35);
    g.fillCircle(gr.x, gr.y + 2 * u, 7 * u);
    g.fillRect(gr.x - 2.5 * u, gr.y - 8 * u, 5 * u, 4 * u);
    g.lineStyle(1.5 * u, 0xcfe3a8, haveGrenade ? 0.95 : 0.35);
    g.lineBetween(gr.x + 2 * u, gr.y - 7 * u, gr.x + 8 * u, gr.y - 4 * u);
    this.buttonLabels.grenade.setVisible(true).setText(String(this.me.grenades)).setFontSize(Math.round(10 * u)).setAlpha(0.95).setPosition(gr.x + 12 * u, gr.y + 11 * u);
    // Reload is an arrow chasing its tail.
    const r = buttons.reload;
    disc(r, BUTTON_DRAW_RADIUS * u, this.me.reloadLeft > 0);
    const arrow = 7 * u;
    g.lineStyle(2 * u, 0xe9f3d8, 0.95);
    g.beginPath();
    g.arc(r.x, r.y, arrow, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(220), false);
    g.strokePath();
    const tip = Phaser.Math.DegToRad(220);
    const tx = r.x + Math.cos(tip) * arrow;
    const ty = r.y + Math.sin(tip) * arrow;
    g.fillStyle(0xe9f3d8, 0.95);
    g.fillTriangle(tx - 4 * u, ty - 3 * u, tx + 3 * u, ty - 4 * u, tx + 1 * u, ty + 4 * u);

    // Use only shows up when there is something in reach: slime green to act, red when it cannot be afforded.
    if (this.nearby) {
      const use = buttons.use;
      const held = this.usePointer !== null;
      const radius = (BUTTON_DRAW_RADIUS + 6) * u * (held ? 0.94 : 1);
      if (this.nearby.affordable) drawBadge(g, use.x, use.y, radius, u, held ? 0.8 : 1);
      else {
        g.fillStyle(HOT.deep, 1);
        g.fillCircle(use.x, use.y, radius);
        g.fillStyle(HOT.mid, 1);
        g.fillCircle(use.x, use.y - radius * 0.1, radius * 0.88);
      }
      this.buttonLabels.use.setVisible(true).setFontSize(Math.round(11 * u)).setAlpha(1).setColor(this.nearby.affordable ? INK.slimeDark : "#ffffff").setStroke(INK.slimeDark, 0);
    }
  }

  /** A red edge that pulses when health is low and flashes when something bites, so a close call is felt without reading the bar. */
  private drawVignette(g: Phaser.GameObjects.Graphics): void {
    const { status } = this.sim;
    const player = this.me;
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

  /** The words for what the use control would do here, with the price, on a pill that is red when you cannot afford it. */
  private drawPrompt(): void {
    const near = this.nearby;
    if (!near || this.sim.status !== "playing") {
      this.promptText.setVisible(false);
      return;
    }
    const { u } = this.layoutNow;
    const what =
      near.kind === "repair"
        ? `HOLD ${this.touch ? "USE" : "E"} TO REBUILD`
        : near.kind === "revive"
          ? `HOLD ${this.touch ? "USE" : "E"} TO REVIVE`
        : `${this.touch ? "TAP USE" : "PRESS E"} · ${near.label.toUpperCase()}${near.cost > 0 ? `  ${near.cost}` : ""}`;
    this.promptText.setText(what).setVisible(true).setColor(near.affordable ? INK.gold : INK.hot).setStroke(INK.stroke, Math.round(3 * u));
    const b = this.promptText.getBounds();
    drawPanel(this.hud, b.x - 16 * u, b.y - 2 * u, b.width + 32 * u, b.height + 4 * u, (b.height + 4 * u) / 2, u, near.affordable ? GOLD : HOT.mid, 0.86);
  }

  /** Arrows on the screen edge for the zombies and pickups just out of view. */
  private drawPointers(g: Phaser.GameObjects.Graphics): void {
    if (this.sim.status !== "playing" || this.sim.secret) return;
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

  /** The move stick is only a soft knob: a dot where the thumb goes, and a bigger one that follows it while held. No ring. */
  private drawPad(g: Phaser.GameObjects.Graphics, home: Point, pad: Pad | null): void {
    const { u } = this.layoutNow;
    const vector = this.padVector(pad);
    const kx = home.x + vector.x * STICK_RADIUS * u;
    const ky = home.y + vector.y * STICK_RADIUS * u;
    if (pad === null) {
      g.fillStyle(0xffffff, 0.16);
      g.fillCircle(kx, ky, KNOB_RADIUS * 1.2 * u);
      return;
    }
    g.fillStyle(0xffffff, 0.08);
    g.fillCircle(home.x, home.y, KNOB_RADIUS * 1.6 * u);
    g.fillStyle(0xffffff, 0.34);
    g.fillCircle(kx, ky, KNOB_RADIUS * 1.5 * u);
  }

  /** A faint ring under the firing thumb, and a red one round the zombie it is locked on to. */
  private drawTouch(g: Phaser.GameObjects.Graphics): void {
    const touch = this.fireTouch;
    if (!touch) return;
    const { u } = this.layoutNow;
    g.lineStyle(2 * u, SLIME.glow, 0.4);
    g.strokeCircle(touch.x, touch.y, KNOB_RADIUS * u);
    const locked = touch.lock ? this.sim.enemies.find((enemy) => enemy.id === touch.lock?.id) : undefined;
    if (!locked || isDormant(locked)) return;
    const at = this.worldToScreen(locked.pos.x, locked.pos.y);
    g.lineStyle(2 * u, COLORS.lock, 0.85);
    g.strokeCircle(at.x, at.y, enemyDef(locked.defId).radius * this.zoom + 5 * u);
  }
}
