import type Phaser from "phaser4";
import { puddleOn, showerAt } from "@/lib/stackacres-td/ambient";
import { easedTowards, WEATHER_TURN_MS } from "@/lib/stackacres-td/daylight";
import type { Fall, Lying } from "@/lib/stackacres-td/sky";
import { DAYLIGHT_DEPTH } from "./daylight-layer";

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

const SPLASH = ["rain-splash-0", "rain-splash-1", "rain-splash-2"];
const DROP_DEPTH = DAYLIGHT_DEPTH - 2;
const OVERCAST_DEPTH = DAYLIGHT_DEPTH - 3;
/** How far a snowflake wanders from side to side as it falls, in pixels, and how long one sway takes. */
const FLAKE_SWAY = { px: 5, ms: 2600 };
const VIEW_PER_DROP = 360;
const MAX_DROPS = 480;
const SPLASH_FRAME_MS = 70;

const DROP_ROWS = [0.2, 0.36, 0.52, 0.66, 0.8, 0.9];
const RING = ["rain-ring-0", "rain-ring-1", "rain-ring-2", "rain-ring-3"];
/** Over the water film and under everything that floats or stands in the water. */
const RING_DEPTH = -9;
const RING_FRAME_MS = 110;
const RING_ROWS: readonly (readonly string[])[] = [
  [".#.", "#.#", ".#."],
  ["..###..", "##...##", "..###.."],
  ["..#####..", "##.....##", "#.......#", "##.....##", "..#####.."],
  ["..##...##..", "#.........#", "...........", "#.........#", "..##...##.."],
];
const RING_ALPHA = [0.9, 0.8, 0.6, 0.35];
const PUDDLE = ["rain-puddle-0", "rain-puddle-1"];
const DRIFT = ["snow-drift-0", "snow-drift-1"];
const RIME = ["frost-rime-0", "frost-rime-1"];
/** Hoar frost: scattered points of white with the grass showing between, never a solid patch. */
const RIME_ROWS: readonly (readonly string[])[] = [
  ["..#...#....#.", "#....#...#...", "...#....#...#", ".#....#....#."],
  ["...#....#.....#.", "#.....#....#....", "..#......#....#.", ".....#.#....#...", ".#........#....#"],
];
const RIME_INK = "rgba(238, 246, 255, 0.8)";
/** On the ground and under everything that stands on it. */
const PUDDLE_DEPTH = -4.6;
const PUDDLE_ROWS: readonly (readonly string[])[] = [
  ["...#########...", ".###ooooo#####.", "###############", "r#############r", ".rr#########rr.", "...rrrrrrrrr..."],
  [
    ".....###########.....",
    "..####oooooooo#####..",
    ".########oooo#######.",
    "#####################",
    "r###################r",
    ".rr###############rr.",
    "...rrrr#######rrrr...",
    ".......rrrrrrr.......",
  ],
];
/** Lying snow: white, brightest along its top, with a blue shadow under its near edge. */
const DRIFT_INK: Record<string, string> = { "#": "rgba(236, 243, 252, 0.9)", o: "rgba(255, 255, 255, 0.98)", r: "rgba(150, 172, 206, 0.7)" };
/** Standing water, a line of sky caught along its top, and the darker lip nearest the eye. */
const PUDDLE_INK: Record<string, string> = { "#": "rgba(74, 112, 160, 0.4)", o: "rgba(214, 234, 250, 0.6)", r: "rgba(34, 54, 88, 0.45)" };
const SPLASH_ROWS: readonly (readonly string[])[] = [
  ["..#..", ".#.#."],
  [".#.#.", "#...#"],
  ["#...#", "....."],
];

interface Drop {
  /** One stamp in the sheet that draws everything falling. */
  image: Phaser.GameObjects.Bob;
  x: number;
  y: number;
  land: number;
  speed: number;
  /** Where in its sway a snowflake is. Rain has none. */
  phase: number;
  /** How tall its stamp is, in pixels. */
  tall: number;
}

/** A streak of wind crossing the view in a storm. */
interface Gust {
  image: Phaser.GameObjects.Rectangle;
  x: number;
  y: number;
  speed: number;
}

const GUST_SPEED = 340;
const GUST_ALPHA = 0.22;

interface Splash {
  image: Phaser.GameObjects.Image;
  born: number;
  /** A drop on open water spreads as a ring instead of bouncing. */
  ring: boolean;
}

export class RainLayer {
  private drops: Drop[] = [];
  /** Everything falling is drawn by this one object: several hundred separate pictures cost a phone far more to
   *  sort and draw than several hundred stamps of one. */
  private sheet: Phaser.GameObjects.Blitter | null = null;
  private splashes: Splash[] = [];
  private gusts: Gust[] = [];
  private overcast: Phaser.GameObjects.Rectangle | null = null;
  /** Outdoors, where rain can fall at all. */
  private outdoors = false;
  /** What is falling, or meant to be. `null` is a dry sky. */
  private fall: Fall | null = null;
  /** What was last falling, so that it can thin away as itself once the sky has cleared. */
  private falling: Fall | null = null;
  /** How far the rain has come on, from 0 to 1. Everything here fades with it. */
  private wet = 0;
  private size = { w: 0, h: 0 };
  private water: ReadonlySet<string> = new Set();
  private pools: (tx: number, ty: number, lying: Lying) => boolean = () => false;
  /** What is lying just now: puddles, drifts or rime. They are not mixed. */
  private lying: Lying = "puddle";
  /** By tile: what lies there, or `null` once the tile is known to stay bare. */
  private puddles = new Map<string, Phaser.GameObjects.Image | null>();
  private puddled = "";
  /** How full the puddles stand, as last drawn. */
  private standing = 0;
  private tile = 16;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
  ) {}

  /** `fall` is what the sky is dropping, if anything. `water` is the area's open water, as "tx,ty" tiles of `tile`
   *  pixels. */
  build(fall: Fall | null, indoor: boolean, mapWidth: number, mapHeight: number, water: ReadonlySet<string> = new Set(), tile = 16, pools: (tx: number, ty: number, lying: Lying) => boolean = () => false): void {
    this.clear();
    this.pools = pools;
    this.water = water;
    this.tile = tile;
    this.outdoors = !indoor;
    this.size = { w: mapWidth, h: mapHeight };
    this.fall = this.outdoors ? fall : null;
    this.falling = this.fall;
    // Walking into a place where it is already raining, the rain is simply there.
    this.wet = this.fall ? 1 : 0;
  }

  /** The weather turning while the farmer stands in it: rain or snow comes on, or clears, over a few seconds. */
  setFall(fall: Fall | null): void {
    this.fall = this.outdoors ? fall : null;
    if (!this.fall) return;
    // Rain turning to snow, or a shower into a storm: what is in the air is swapped for the new kind.
    if (this.falling && this.falling !== this.fall) this.clearFalling();
    this.falling = this.fall;
  }

  /** `damp` is how much yesterday's weather has left lying, from 0 to 1, and `left` what it is: puddles and drifts
   *  outlast the rain and snow that made them. */
  update(time: number, delta: number, view: Phaser.Geom.Rectangle, reducedMotion: boolean, damp = 0, left: Lying = "puddle"): void {
    const on = this.fall !== null;
    if (this.wet !== (on ? 1 : 0)) {
      this.wet = reducedMotion ? (on ? 1 : 0) : easedTowards(this.wet, on, Math.min(delta, 100), WEATHER_TURN_MS);
    }
    const fall = this.falling;
    const falling = this.wet > 0 && fall !== null;
    // What falls lies while it falls, and yesterday's may still be going. Today's wins where the two differ.
    const standing = this.outdoors ? Math.max(falling ? this.wet : 0, damp) : 0;
    const lying = falling ? fall.lies : left;
    if (lying !== this.lying) {
      this.clearPuddles();
      this.lying = lying;
    }
    if (!falling && standing <= 0) {
      if (this.overcast || this.puddles.size > 0 || this.drops.length > 0) this.clearAll();
      return;
    }
    this.ensureTextures();
    if (standing <= 0) {
      if (this.puddles.size > 0) this.clearPuddles();
    } else {
      this.layPuddles(view, standing);
      if (standing !== this.standing) {
        this.standing = standing;
        for (const puddle of this.puddles.values()) puddle?.setAlpha(standing);
      }
    }
    this.playSplashes(time);
    if (falling) {
      this.fallDrops(time, delta, view, reducedMotion, fall);
    } else if (this.overcast) {
      // Dry overhead, wet underfoot.
      this.overcast.destroy();
      this.overcast = null;
      this.clearFalling();
    }
  }

  /** The cloud over the map and whatever comes out of it. */
  private fallDrops(time: number, delta: number, view: Phaser.Geom.Rectangle, reducedMotion: boolean, fall: Fall): void {
    this.overcast ??= this.keep(
      this.scene.add
        .rectangle(-160, -160, this.size.w + 320, this.size.h + 320, 0x34465e)
        .setOrigin(0, 0)
        .setDepth(OVERCAST_DEPTH),
    );
    this.overcast.setAlpha(this.wet * fall.cloud);
    if (reducedMotion) {
      this.clearFalling();
      return;
    }
    this.blowGusts(delta, view, fall);
    const snow = fall.kind === "snow";
    const sheet = (this.sheet ??= this.keep(this.scene.add.blitter(0, 0, this.fallTexture(fall)).setDepth(DROP_DEPTH)));
    // Snow does not come in waves: it settles in and keeps on.
    const strength = this.wet * fall.density * (snow ? 1 : showerAt(time));
    const want = Math.round(Math.min(MAX_DROPS, ((view.width * view.height) / VIEW_PER_DROP) * strength));
    while (this.drops.length < want) this.drops.push(this.spawn(sheet, view, true, fall));
    while (this.drops.length > want) this.drops.pop()?.image.destroy();

    const dt = Math.min(delta, 100) / 1000;
    for (const drop of this.drops) {
      drop.y += drop.speed * dt;
      drop.x += fall.slant * drop.speed * dt;
      const off = drop.x < view.x - 40 || drop.x > view.right + 40 || drop.y < view.y - 80;
      if (drop.y >= drop.land || off) {
        if (!off && !snow && drop.land < view.bottom) this.splash(drop.x, drop.land, time);
        this.respawn(drop, view, false, fall);
      }
      const sway = snow ? Math.sin(time / FLAKE_SWAY.ms + drop.phase) * FLAKE_SWAY.px : 0;
      // A stamp is placed by its top left corner; the drop is where its foot is.
      drop.image.x = Math.round(drop.x + sway);
      drop.image.y = Math.round(drop.y) - drop.tall;
    }
  }

  private playSplashes(time: number): void {
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const splash = this.splashes[i];
      const frames = splash.ring ? RING : SPLASH;
      const frame = Math.floor((time - splash.born) / (splash.ring ? RING_FRAME_MS : SPLASH_FRAME_MS));
      if (frame >= frames.length) {
        splash.image.destroy();
        this.splashes.splice(i, 1);
      } else {
        splash.image.setTexture(frames[frame]);
        if (splash.ring) splash.image.setAlpha(RING_ALPHA[frame]);
      }
    }
  }

  /** Puddles lie where the ground lets them, on the tiles in and just round the view. They are still: reduced motion
   *  keeps them. */
  private layPuddles(view: Phaser.Geom.Rectangle, standing: number): void {
    const left = Math.floor(view.x / this.tile) - 1;
    const top = Math.floor(view.y / this.tile) - 1;
    const right = Math.floor(view.right / this.tile) + 1;
    const bottom = Math.floor(view.bottom / this.tile) + 1;
    const span = `${left},${top},${right},${bottom}`;
    if (span === this.puddled) return;
    this.puddled = span;
    for (const [key, image] of this.puddles) {
      const [tx, ty] = key.split(",").map(Number);
      if (tx >= left && tx <= right && ty >= top && ty <= bottom) continue;
      image?.destroy();
      this.puddles.delete(key);
    }
    for (let ty = top; ty <= bottom; ty += 1) {
      for (let tx = left; tx <= right; tx += 1) {
        const spot = puddleOn(tx, ty, this.lying);
        const key = `${tx},${ty}`;
        if (!spot || this.puddles.has(key)) continue;
        this.puddles.set(
          key,
          this.pools(tx, ty, this.lying)
            ? this.keep(
                this.scene.add
                  .image(tx * this.tile + spot.dx, ty * this.tile + spot.dy, (this.lying === "drift" ? DRIFT : this.lying === "rime" ? RIME : PUDDLE)[spot.wide ? 1 : 0])
                  .setOrigin(0, 0)
                  .setDepth(PUDDLE_DEPTH)
                  .setAlpha(standing),
              )
            : null,
        );
      }
    }
  }

  /** Whether this spot is standing water just now: a boot that lands here splashes. */
  inPuddle(x: number, y: number): boolean {
    return this.lying === "puddle" && this.liesAt(x, y);
  }

  /** Whether this spot is lying snow just now: a boot that lands here kicks some up. */
  inDrift(x: number, y: number): boolean {
    return this.lying === "drift" && this.liesAt(x, y);
  }

  private liesAt(x: number, y: number): boolean {
    if (this.standing < 0.5) return false;
    const image = this.puddles.get(`${Math.floor(x / this.tile)},${Math.floor(y / this.tile)}`);
    return !!image && x >= image.x && x < image.x + image.width && y >= image.y && y < image.y + image.height;
  }

  /** The farmer's boot coming down on wet ground. */
  step(x: number, y: number, time: number): void {
    if (this.wet >= 0.5 || this.inPuddle(x, y)) this.splash(x, y + 1, time);
  }

  private spawn(sheet: Phaser.GameObjects.Blitter, view: Phaser.Geom.Rectangle, anywhere: boolean, fall: Fall): Drop {
    const big = Math.random() < 0.3;
    const frame = fall.kind === "snow" ? (big ? "flake-1" : "flake-0") : "drop";
    const tall = fall.kind === "snow" ? (big ? 2 : 1) : DROP_ROWS.length;
    const drop: Drop = { image: sheet.create(0, 0, frame), x: 0, y: 0, land: 0, speed: fall.speed, phase: Math.random() * Math.PI * 2, tall };
    this.respawn(drop, view, anywhere, fall);
    return drop;
  }

  /** The picture everything falling is stamped from, drawn once for each kind and slant: a raindrop is a streak
   *  leaning the way it is blown, a snowflake a dot or a larger dot. */
  private fallTexture(fall: Fall): string {
    const key = `fall:${fall.kind}:${fall.slant}`;
    const textures = this.scene.textures;
    if (textures.exists(key)) return key;
    const lean = Math.ceil(Math.abs(fall.slant) * (DROP_ROWS.length - 1));
    const canvas = textures.createCanvas(key, Math.max(4, lean + 1), DROP_ROWS.length + 2);
    if (!canvas) return key;
    const ctx = canvas.getContext();
    if (fall.kind === "snow") {
      ctx.fillStyle = "rgba(246, 250, 255, 0.95)";
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillRect(2, 0, 2, 2);
      canvas.add("flake-0", 0, 0, 0, 1, 1);
      canvas.add("flake-1", 0, 2, 0, 2, 2);
    } else {
      // Blown from the right: the top of the streak is that way of its foot.
      DROP_ROWS.forEach((alpha, y) => {
        ctx.fillStyle = `rgba(214, 234, 246, ${alpha})`;
        ctx.fillRect(Math.round(Math.abs(fall.slant) * (DROP_ROWS.length - 1 - y)), y, 1, 1);
      });
      canvas.add("drop", 0, 0, 0, lean + 1, DROP_ROWS.length);
    }
    canvas.refresh();
    return key;
  }

  private respawn(drop: Drop, view: Phaser.Geom.Rectangle, anywhere: boolean, fall: Fall): void {
    drop.speed = fall.speed * (0.85 + Math.random() * 0.3);
    drop.land = view.y + Math.random() * (view.height + 24);
    drop.y = anywhere ? view.y + Math.random() * view.height - 20 : view.y - 10 - Math.random() * 40;
    drop.x = view.x + Math.random() * (view.width + 40);
    if (drop.y > drop.land) drop.y = drop.land - 20;
    drop.image.setAlpha(fall.kind === "snow" ? 0.7 + Math.random() * 0.3 : 0.55 + Math.random() * 0.35);
  }

  private splash(x: number, y: number, time: number): void {
    if (this.splashes.length > 60) return;
    const ring = this.water.has(`${Math.floor(x / this.tile)},${Math.floor(y / this.tile)}`) || this.inPuddle(x, y);
    const image = ring
      ? this.keep(this.scene.add.image(Math.round(x), Math.round(y), RING[0]).setDepth(RING_DEPTH).setAlpha(RING_ALPHA[0]))
      : this.keep(this.scene.add.image(Math.round(x), Math.round(y), SPLASH[0]).setOrigin(0.5, 1).setDepth(y - 6).setAlpha(0.7));
    this.splashes.push({ image, born: time, ring });
  }

  private clearDrops(): void {
    this.clearFalling();
    for (const splash of this.splashes) splash.image.destroy();
    this.splashes = [];
  }

  /** A storm's wind, drawn as a few long pale streaks that cross the view the way the rain is driven. */
  private blowGusts(delta: number, view: Phaser.Geom.Rectangle, fall: Fall): void {
    const want = Math.round(fall.gusts * this.wet);
    while (this.gusts.length > want) this.gusts.pop()?.image.destroy();
    while (this.gusts.length < want) {
      const image = this.keep(this.scene.add.rectangle(0, 0, 16 + Math.random() * 18, 1, 0xdcebf5).setOrigin(0, 0.5).setDepth(DROP_DEPTH).setAlpha(GUST_ALPHA));
      // Somewhere across the view at first, so they do not all come in together.
      this.gusts.push({ image, x: view.x + Math.random() * view.width, y: view.y + Math.random() * view.height, speed: GUST_SPEED * (0.8 + Math.random() * 0.4) });
    }
    const dt = Math.min(delta, 100) / 1000;
    for (const gust of this.gusts) {
      gust.x -= gust.speed * dt;
      gust.y += gust.speed * dt * 0.12;
      if (gust.x < view.x - 40) {
        gust.x = view.right + Math.random() * 60;
        gust.y = view.y + Math.random() * view.height;
      }
      gust.image.setPosition(Math.round(gust.x), Math.round(gust.y));
    }
  }

  /** Takes everything out of the air. The sheet goes with it: the next fall may be another kind. */
  private clearFalling(): void {
    if (this.sheet?.active) this.sheet.destroy();
    this.sheet = null;
    this.drops = [];
    for (const gust of this.gusts) if (gust.image.active) gust.image.destroy();
    this.gusts = [];
  }

  private clearPuddles(): void {
    for (const image of this.puddles.values()) image?.destroy();
    this.puddles.clear();
    this.puddled = "";
    this.standing = 0;
  }

  private clearAll(): void {
    this.clearDrops();
    this.clearPuddles();
    this.overcast?.destroy();
    this.overcast = null;
  }

  private clear(): void {
    this.clearAll();
    this.fall = null;
    this.falling = null;
    this.wet = 0;
  }

  private ensureTextures(): void {
    const textures = this.scene.textures;
    this.stamp(SPLASH, SPLASH_ROWS);
    this.stamp(RING, RING_ROWS);
    RIME.forEach((key, i) => {
      if (textures.exists(key)) return;
      const rows = RIME_ROWS[i];
      const canvas = textures.createCanvas(key, rows[0].length, rows.length);
      if (!canvas) return;
      const ctx = canvas.getContext();
      ctx.fillStyle = RIME_INK;
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) if (row[x] === "#") ctx.fillRect(x, y, 1, 1);
      });
      canvas.refresh();
    });
    for (const [keys, ink] of [[PUDDLE, PUDDLE_INK], [DRIFT, DRIFT_INK]] as const) {
      keys.forEach((key, i) => {
        if (textures.exists(key)) return;
        const rows = PUDDLE_ROWS[i];
        const canvas = textures.createCanvas(key, rows[0].length, rows.length);
        if (!canvas) return;
        const ctx = canvas.getContext();
        rows.forEach((row, y) => {
          for (let x = 0; x < row.length; x++) {
            if (row[x] === ".") continue;
            ctx.fillStyle = ink[row[x]];
            ctx.fillRect(x, y, 1, 1);
          }
        });
        canvas.refresh();
      });
    }
  }

  private stamp(keys: readonly string[], art: readonly (readonly string[])[]): void {
    const textures = this.scene.textures;
    keys.forEach((key, i) => {
      if (textures.exists(key)) return;
      const rows = art[i];
      const canvas = textures.createCanvas(key, rows[0].length, rows.length);
      if (!canvas) return;
      const ctx = canvas.getContext();
      ctx.fillStyle = "rgba(220, 238, 248, 0.85)";
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) if (row[x] === "#") ctx.fillRect(x, y, 1, 1);
      });
      canvas.refresh();
    });
  }
}
