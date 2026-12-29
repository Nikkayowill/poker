import * as Phaser from "phaser";
import { newTrigger, shotFired } from "@/lib/stackdead/aim";
import { landingCues } from "@/lib/stackdead/audio";
import { earnedMedals, medalById, mergeMedals } from "@/lib/stackdead/medals";
import { FRAME, GUN_ART, SHEETS } from "@/lib/stackdead/people";
import { applyRun, loadProgress, saveProgress, type Progress, type RunResult } from "@/lib/stackdead/progress";
import { createState, currentWeapon, enemyDef, interactionFor, isDown, NO_INPUT, isSleepingGuardian, livePlayers, STEP_SECONDS, step, type Interaction } from "@/lib/stackdead/sim";
import { TOWN_ARENA } from "@/lib/stackdead/town";
import type { EnemyState, PlayerInput, PlayerState, SimEvent, SimState } from "@/lib/stackdead/types";
import { sensedEnemies } from "@/lib/stackdead/vision";
import { WORLD_ART } from "@/lib/stackdead/world-art";
import { BossFx } from "./boss-fx";
import { GunFx } from "./gun-fx";
import { PersonFx, type FxOptions } from "./person-fx";
import { Controls } from "./scene/controls";
import { Effects } from "./scene/effects";
import { Hud } from "./scene/hud";
import { Night } from "./scene/night";
import { PartyLink } from "./scene/party-link";
import { PeopleView } from "./scene/people-view";
import { react } from "./scene/reactions";
import { type Insets, type NetPlay, type Point, type ButtonName, type Layout, type SceneShared, ART, PAUSE_RADIUS, reducedMotion } from "./scene/shared";
import { SoundFeed } from "./scene/sound-feed";
import { WorldPainter } from "./scene/world-painter";
import { WorldView } from "./scene/world-view";
import { StackDeadAudio } from "./stackdead-audio";

export type { Insets, NetPlay } from "./scene/shared";

interface SceneOptions {
  touch: boolean;
  /** Device pixels per CSS pixel the canvas is drawn at. */
  pixelRatio: () => number;
  insets: () => Insets;
  onReady?: () => void;
  net?: NetPlay;
  onRunEnd?: () => void;
}

const TOWN_VIEW = 0.8;
const TOWN_RETRY_MS = 2000;
const MAX_FRAME_SECONDS = 0.1;
const RESTART_LOCKOUT_MS = 700;
const PHONE_VIEW_HEIGHT = 520;
const CAMERA_FOLLOW_RATE = 12;
const BUTTON_RISE = 70;

/**
 * The Phaser side of StackDead. It owns the run loop (lib/stackdead/sim at a fixed 60 Hz, or a party's host),
 * the camera and pausing. Drawing, input, sound and party networking
 * are in ./scene, one file each; start at scene/shared.ts.
 */
export class StackDeadScene extends Phaser.Scene implements SceneShared {
  sim: SimState;
  readonly net: NetPlay | null;
  localPlayer = 0;
  private lastStatus: SimState["status"] = "playing";
  private accumulator = 0;
  private diedAt = 0;
  private paused = false;
  /** Paused by the player. `paused` is separate: the page sets it for a phone held upright. */
  manualPause = false;
  touch: boolean;
  layoutNow: Layout = {
    u: 1,
    width: 0,
    height: 0,
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    moveHome: { x: 0, y: 0 },
    pauseHome: { x: 0, y: 0 },
    buttons: { reload: { x: 0, y: 0 }, swap: { x: 0, y: 0 }, use: { x: 0, y: 0 }, melee: { x: 0, y: 0 }, grenade: { x: 0, y: 0 } },
  };
  private cam = { x: 0, y: 0 };

  worldLayer!: Phaser.GameObjects.Layer;
  private hudLayer!: Phaser.GameObjects.Layer;
  private hudCamera!: Phaser.Cameras.Scene2D.Camera;

  private readonly worldView = new WorldView(this);
  private painter!: WorldPainter;
  private night!: Night;
  people!: PeopleView;
  hud!: Hud;
  readonly effects: Effects = new Effects(this);
  readonly controls: Controls = new Controls(this);
  private party: PartyLink | null = null;
  gunFx!: GunFx;
  bossFx!: BossFx;
  personFx!: PersonFx;
  audio!: StackDeadAudio;
  soundFeed!: SoundFeed;
  private muted = false;

  nearby: Interaction | null = null;
  sensed: { enemy: EnemyState; strength: number }[] = [];
  lowQuality = false;
  private slowFor = 0;
  banner: { text: string; left: number; size?: number } = { text: "", left: 0 };
  hint = { text: "", left: 0 };
  reading = { title: "", text: "", left: 0 };
  readonly showFps = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("fps");
  progress: Progress;
  result: RunResult | null = null;
  private medalsSeen = new Set<string>();
  runMedals: string[] = [];
  private medalClock = 0;
  private townLoading = false;
  private townWait = false;
  private townRetryAt = 0;

  get me(): PlayerState {
    return this.sim.players[this.localPlayer];
  }

  constructor(private readonly options: SceneOptions) {
    super("stackdead");
    this.touch = options.touch;
    this.progress = loadProgress();
    this.medalsSeen = new Set(this.progress.medals);
    this.net = options.net ?? null;
    if (this.net) {
      this.localPlayer = this.net.localPlayer;
      const first = this.net.role.kind === "host" ? this.net.role.host.state : this.net.role.guest.state;
      if (!first) throw new Error("A party screen needs a run to draw");
      this.sim = first;
      this.party = new PartyLink(this, this.net, first);
    } else {
      this.sim = this.newRun();
    }
    this.lastStatus = this.sim.status;
  }

  private newRun(): SimState {
    return createState((Math.random() * 2 ** 31) >>> 0);
  }

  private get townLoaded(): boolean {
    return this.textures.exists("town-ground") && this.textures.exists("town-props");
  }

  prefetchTown(): void {
    if (this.townLoaded || this.townLoading || this.time.now < this.townRetryAt) return;
    this.townLoading = true;
    this.load.image("town-ground", `${ART}/world/town-ground.webp`);
    this.load.atlas("town-props", `${ART}/world/town-props.png`, `${ART}/world/town-props.json`);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      this.townLoading = false;
      if (!this.townLoaded) this.townRetryAt = this.time.now + TOWN_RETRY_MS;
    });
    this.load.start();
  }

  /**
   * The bus moves the run to the town; the world follows once its pictures are in. Until then a solo run is
   * held still and a failed download is retried.
   */
  private syncWorld(): void {
    const arena = this.sim.arena;
    if (arena === this.worldView.builtArena) {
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

  private rebuildWorld(): void {
    this.worldView.destroy();
    this.worldView.build();
    // Back on the farm the town's pictures are only taking up memory.
    if (this.sim.arena !== TOWN_ARENA) for (const key of ["town-ground", "town-props"]) this.textures.remove(key);
    this.clearActors();
    this.onResize();
    if (this.sim.arena === TOWN_ARENA) {
      this.cameras.main.fadeIn(900, 0, 0, 0);
      this.banner = { text: "THE TOWN SQUARE", left: 3, size: 30 };
    }
  }

  /** Drops everything on screen that belongs to the old run or map. */
  private clearActors(): void {
    this.people.clear();
    this.worldView.clearBarrels();
    this.effects.clear();
    this.gunFx.clear();
    this.bossFx.clear();
    this.personFx.clear();
    this.soundFeed?.forgetPosition();
    this.cam = { ...this.me.pos };
  }

  preload(): void {
    for (const name of SHEETS) this.load.spritesheet(`sheet-${name}`, `${ART}/people/${name}.png`, { frameWidth: FRAME, frameHeight: FRAME });
    for (const id of Object.keys(GUN_ART)) this.load.image(`gun-${id}`, `${ART}/gun-${id}.png`);
    for (const piece of ["upper", "fore", "fist"]) this.load.image(`arm-${piece}`, `${ART}/arm-${piece}.png`);
    this.load.image("face", "/stackdead/card.png");
    for (const size of ["small", "mid", "big"]) for (const frame of [0, 1]) this.load.image(`flash-${size}-${frame}`, `${ART}/flash-${size}-${frame}.png`);
    for (let frame = 0; frame < 4; frame += 1) this.load.image(`flame-${frame}`, `${ART}/flame-${frame}.png`);
    for (const art of WORLD_ART) this.load.image(`world-${art}`, `${ART}/world/${art}.png`);
    for (const name of ["fence-rail", "water", "water-glint"]) this.load.image(`world-${name}`, `${ART}/world/${name}.png`);
    this.load.image("world-ground", `${ART}/world/ground.webp`);
    StackDeadAudio.preload(this);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x233814);
    this.cam = { ...this.sim.arena.playerSpawn };

    this.worldLayer = this.add.layer();
    this.hudLayer = this.add.layer();
    this.hudLayer.setDepth(100);

    for (const key of this.textures.getTextureKeys()) {
      if (/^(sheet|gun|arm|flash|flame|world)-/.test(key)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }

    this.painter = new WorldPainter(this);
    this.people = new PeopleView(this);
    this.worldView.build();
    const flash = this.add.image(0, 0, "flash-small-0");
    this.worldLayer.add(flash);
    const quality = { lowQuality: () => this.lowQuality, reducedMotion };
    this.gunFx = new GunFx(this, flash, (speed, kind) => {
      if (this.sim.status === "playing") this.soundFeed.playCues(landingCues(Math.random, speed, kind));
    }, {
      ...quality,
      holder: () => ({ pos: this.me.pos, aim: this.me.aim, weaponId: currentWeapon(this.me).id, reloading: this.me.reloadLeft > 0, reloadDuration: currentWeapon(this.me).reloadDuration }),
    });
    const fxOptions: FxOptions = {
      ...quality,
      emit: (x, y, vx, vy, life, color, size) => this.effects.addParticle({ x, y, vx, vy, life, max: life, color, size }),
    };
    this.bossFx = new BossFx(fxOptions);
    this.personFx = new PersonFx(fxOptions);

    this.night = new Night(this, this.hudLayer);
    this.hud = new Hud(this, this.hudLayer);

    // The HUD is drawn by its own camera at 1:1 so the world camera's zoom never scales it.
    this.hudCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.cameras.main.ignore(this.hudLayer);
    this.hudCamera.ignore(this.worldLayer);

    this.showFirstRunHint();
    this.controls.setup();
    const onHidden = (): void => {
      if (document.hidden && this.sim.status === "playing") this.setManualPause(true);
    };
    document.addEventListener("visibilitychange", onHidden);
    this.whenGone(() => document.removeEventListener("visibilitychange", onHidden));
    this.scale.on("resize", this.onResize, this);
    this.whenGone(() => this.scale.off("resize", this.onResize, this));
    this.onResize();

    this.audio = new StackDeadAudio(this);
    this.audio.setMuted(this.muted);
    this.audio.setPaused(this.paused);
    this.audio.startMusic();
    this.soundFeed = new SoundFeed(this);
    if (this.party) this.party.join();

    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __stackdead?: unknown }).__stackdead = {
        scene: this,
        state: () => this.sim,
        heard: () => [...this.soundFeed.heard],
        interaction: () => this.nearby,
      };
    }
    this.options.onReady?.();
  }

  private showFirstRunHint(): void {
    if (this.progress.runs > 0) return;
    this.banner = {
      text: this.touch ? "THUMB ON THE STICK MOVES · TOUCH ANYWHERE ELSE TO SHOOT THERE\nHOLD USE AT A WINDOW TO REBUILD IT" : "WASD MOVES · MOUSE AIMS · CLICK FIRES\nHOLD E AT A WINDOW TO REBUILD IT",
      left: 3,
      size: 12,
    };
  }

  /** Can be called before the scene has started. */
  setMuted(muted: boolean): void {
    this.muted = muted;
    this.audio?.setMuted(muted);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.audio?.setPaused(paused || this.manualPause);
    this.accumulator = 0;
    if (paused) {
      this.controls.releaseSticks();
      // The run goes on for the others: nobody should keep walking or shooting while this screen is paused.
      const role = this.net?.role;
      if (role?.kind === "host") role.host.setLocalInput(NO_INPUT);
      else if (role?.kind === "guest") role.guest.setInput(NO_INPUT);
    }
  }

  private setManualPause(on: boolean): void {
    // The world cannot be stopped for one person while others are in it.
    if (this.net && on) return;
    if (this.manualPause === on) return;
    this.manualPause = on;
    this.audio?.setPaused(on || this.paused);
    this.accumulator = 0;
    if (this.hud) this.hud.pause.view = "menu";
    if (on) {
      this.reading.left = 0;
      this.controls.releaseSticks();
      this.controls.trigger = newTrigger();
      this.hud.draw();
    }
  }

  togglePause(): void {
    if (this.manualPause && this.hud.pause.view !== "menu") {
      this.hud.pause.press("back");
      return;
    }
    if (this.sim.status === "playing" || this.manualPause) this.setManualPause(!this.manualPause);
  }

  handleMenuTap(pointer: Phaser.Input.Pointer): boolean {
    if (this.paused) return true;
    if (this.manualPause) {
      const hit = this.hud.pause.buttons.find((button) => button.rect.contains(pointer.x, pointer.y));
      if (hit) this.hud.pause.press(hit.id);
      else if (this.hud.pause.view === "menu") this.setManualPause(false);
      return true;
    }
    const { pauseHome, u } = this.layoutNow;
    if (!this.net && this.sim.status === "playing" && Math.hypot(pointer.x - pauseHome.x, pointer.y - pauseHome.y) <= PAUSE_RADIUS * u) {
      this.setManualPause(true);
      return true;
    }
    if (this.reading.left > 0 && this.hud.noteBox?.contains(pointer.x, pointer.y)) {
      this.reading.left = 0;
      return true;
    }
    if (this.sim.status !== "playing") {
      if (this.time.now - this.diedAt > RESTART_LOCKOUT_MS) this.restart();
      return true;
    }
    return false;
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

  /** The input as it stands now. For tests. */
  readInput(): PlayerInput {
    return this.controls.readInput();
  }

  update(_time: number, deltaMs: number): void {
    if (this.paused || this.manualPause) return;
    const frame = Math.min(deltaMs / 1000, MAX_FRAME_SECONDS);
    this.slowFor = deltaMs > 34 ? this.slowFor + frame : Math.max(0, this.slowFor - frame * 2);
    if (this.slowFor > 2) this.lowQuality = true;
    this.accumulator += frame;
    this.worldView.scrollWater(frame);
    this.syncWorld();
    if (this.net) {
      this.accumulator = 0;
      this.party?.play(frame);
    } else {
      while (this.accumulator >= STEP_SECONDS) {
        this.accumulator -= STEP_SECONDS;
        if (this.townWait) continue;
        step(this.sim, [this.controls.takeInput()]);
        this.stepDone(this.sim.events, STEP_SECONDS);
      }
    }

    this.checkMedals();
    this.soundFeed.update(frame);
    if (this.hint.left > 0) this.hint.left -= frame;
    this.effects.update(frame);
    this.people.updateCorpses(frame);
    this.bossFx.update(frame, this.sim.enemies, enemyDef);
    this.personFx.update(frame, this.sim.enemies);
    this.gunFx.update(frame);
    this.updateCamera(frame);
    this.sensed = sensedEnemies(this.me.pos, this.sim.enemies.filter((enemy) => !isSleepingGuardian(enemy)));
    this.nearby = this.sim.status === "playing" ? interactionFor(this.sim, this.me) : null;
    this.hud.updatePopups(frame);
    this.worldView.updateRoofs(frame);
    this.worldView.drawBarricades();
    this.worldView.updateSecret();
    this.worldView.syncBarrels();
    this.painter.draw();
    this.people.sync();
    this.night.update();
    if (this.sim.players.length > 1 && this.sim.status === "playing" && isDown(this.me)) {
      this.banner = { text: this.me.out ? "YOU BLED OUT\nBACK NEXT ROUND" : `YOU'RE DOWN\nBLEEDING OUT IN ${Math.ceil(this.me.bleedLeft)}`, left: 0.2, size: 22 };
    }
    this.hud.draw();
    if (this.banner.left > 0) this.banner.left -= frame;
    if (this.reading.left > 0) this.reading.left -= frame;
  }

  stepDone(events: readonly SimEvent[], dt: number): void {
    this.controls.trackMotion(dt);
    this.party?.expireGuesses();
    // Nobody is looking at a hidden tab: there is nothing to show or play, only the run to keep going.
    for (const event of document.hidden ? [] : events) {
      if (event.type === "shot" && event.player === this.localPlayer) {
        // Already shown when the trigger went down; the host is only confirming it.
        if (this.party?.confirmsGuess()) continue;
        shotFired(this.controls.trigger);
      }
      try {
        react(this, event);
        this.soundFeed.hearFrom(this.playerOf(event), event);
      } catch (error) {
        // In a party the event came off a public channel, and throwing here would stop the frame loop for good.
        if (!this.net) throw error;
        console.warn("StackDead: could not show a party event", event.type, error);
      }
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

  private playerOf(event: SimEvent): PlayerState {
    const who = "player" in event ? event.player : "by" in event ? event.by : undefined;
    return (typeof who === "number" ? this.sim.players[who] : undefined) ?? this.me;
  }

  nameOf(id: number): string {
    return (this.net?.names[id] ?? `Player ${id + 1}`).toUpperCase();
  }

  /** Runs `undo` when the scene is shut down or the whole game is destroyed, whichever comes, and only once. */
  whenGone(undo: () => void): void {
    let done = false;
    const once = () => {
      if (done) return;
      done = true;
      undo();
    };
    this.events.once("shutdown", once);
    this.events.once("destroy", once);
  }

  /** Kept as soon as it is earned, so quitting does not lose it. */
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

  restart(): void {
    if (this.net) return;
    this.sim = this.newRun();
    this.lastStatus = "playing";
    if (this.sim.arena !== this.worldView.builtArena) this.rebuildWorld();
    this.clearActors();
    this.result = null;
    this.medalsSeen = new Set(this.progress.medals);
    this.runMedals = [];
    this.medalClock = 0;
    this.soundFeed.reset();
    this.controls.reset();
    this.hint.left = 0;
    this.hud.clearPopups();
    this.accumulator = 0;
    this.banner.left = 0;
    this.reading.left = 0;
  }

  get zoom(): number {
    return this.cameras.main.zoom;
  }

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
    const watching = isDown(this.me) ? livePlayers(this.sim)[0] ?? this.me : this.me;
    const target = this.clampCamera(watching.pos.x, watching.pos.y);
    const blend = Math.min(1, CAMERA_FOLLOW_RATE * frame);
    this.cam.x += (target.x - this.cam.x) * blend;
    this.cam.y += (target.y - this.cam.y) * blend;
    const { width, height } = this.layoutNow;
    this.cameras.main.setScroll(this.cam.x + this.gunFx.kick.x - width / 2, this.cam.y + this.gunFx.kick.y - height / 2);
  }

  worldToScreen(x: number, y: number): Point {
    const { width, height } = this.layoutNow;
    const kick = this.gunFx?.kick ?? { x: 0, y: 0 };
    return { x: (x - this.cam.x - kick.x) * this.zoom + width / 2, y: (y - this.cam.y - kick.y) * this.zoom + height / 2 };
  }

  screenToWorld(x: number, y: number): Point {
    const { width, height } = this.layoutNow;
    const kick = this.gunFx?.kick ?? { x: 0, y: 0 };
    return { x: (x - width / 2) / this.zoom + this.cam.x + kick.x, y: (y - height / 2) / this.zoom + this.cam.y + kick.y };
  }

  buzz(ms: number): void {
    if (ms > 0 && this.touch && !reducedMotion()) navigator.vibrate?.(ms);
  }

  private onResize(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const u = Math.max(1, this.options.pixelRatio());
    const css = this.options.insets();
    const insets: Insets = { top: css.top * u, right: css.right * u, bottom: css.bottom * u, left: css.left * u };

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
    this.night.resize(width, height);

    const zoom = this.touch
      ? Phaser.Math.Clamp(height / PHONE_VIEW_HEIGHT, 0.6 * u, 3 * u)
      : Phaser.Math.Clamp(Math.min(width / 1500, height / 880), 0.4 * u, 2 * u);
    this.cameras.main.setZoom(this.sim.arena === TOWN_ARENA ? zoom * TOWN_VIEW : zoom);

    this.hud.place();
  }
}
