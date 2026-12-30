import type Phaser from "phaser";
import { DAYLIGHT_DEPTH } from "./daylight-layer";

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

const DROP = "rain-drop";
const SPLASH = ["rain-splash-0", "rain-splash-1", "rain-splash-2"];
const DROP_DEPTH = DAYLIGHT_DEPTH - 2;
const OVERCAST_DEPTH = DAYLIGHT_DEPTH - 3;
const FALL = 230;
const DRIFT = -38;
const VIEW_PER_DROP = 360;
const MAX_DROPS = 320;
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
const SPLASH_ROWS: readonly (readonly string[])[] = [
  ["..#..", ".#.#."],
  [".#.#.", "#...#"],
  ["#...#", "....."],
];

interface Drop {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  land: number;
  speed: number;
}

interface Splash {
  image: Phaser.GameObjects.Image;
  born: number;
  /** A drop on open water spreads as a ring instead of bouncing. */
  ring: boolean;
}

export class RainLayer {
  private drops: Drop[] = [];
  private splashes: Splash[] = [];
  private overcast: Phaser.GameObjects.Rectangle | null = null;
  private on = false;
  private water: ReadonlySet<string> = new Set();
  private tile = 16;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
  ) {}

  /** `water` is the area's open water, as "tx,ty" tiles of `tile` pixels. */
  build(rainy: boolean, indoor: boolean, mapWidth: number, mapHeight: number, water: ReadonlySet<string> = new Set(), tile = 16): void {
    this.clear();
    this.water = water;
    this.tile = tile;
    this.on = rainy && !indoor;
    if (!this.on) return;
    this.ensureTextures();
    this.overcast = this.keep(
      this.scene.add
        .rectangle(-160, -160, mapWidth + 320, mapHeight + 320, 0x34465e, 0.2)
        .setOrigin(0, 0)
        .setDepth(OVERCAST_DEPTH),
    );
  }

  update(time: number, delta: number, view: Phaser.Geom.Rectangle, reducedMotion: boolean): void {
    if (!this.on) return;
    if (reducedMotion) {
      if (this.drops.length > 0 || this.splashes.length > 0) this.clearDrops();
      return;
    }
    const want = Math.min(MAX_DROPS, Math.round((view.width * view.height) / VIEW_PER_DROP));
    while (this.drops.length < want) this.drops.push(this.spawn(view, true));
    while (this.drops.length > want) this.drops.pop()?.image.destroy();

    const dt = Math.min(delta, 100) / 1000;
    for (const drop of this.drops) {
      drop.y += drop.speed * dt;
      drop.x += DRIFT * (drop.speed / FALL) * dt;
      const off = drop.x < view.x - 40 || drop.x > view.right + 40 || drop.y < view.y - 80;
      if (drop.y >= drop.land || off) {
        if (!off && drop.land < view.bottom) this.splash(drop.x, drop.land, time);
        this.respawn(drop, view);
      }
      drop.image.setPosition(Math.round(drop.x), Math.round(drop.y));
    }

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

  /** The farmer's boot coming down on wet ground. */
  step(x: number, y: number, time: number): void {
    if (this.on) this.splash(x, y + 1, time);
  }

  private spawn(view: Phaser.Geom.Rectangle, anywhere: boolean): Drop {
    const image = this.keep(this.scene.add.image(0, 0, DROP).setOrigin(0.5, 1).setDepth(DROP_DEPTH));
    image.setRotation(Math.atan2(-DRIFT, FALL));
    const drop: Drop = { image, x: 0, y: 0, land: 0, speed: FALL };
    this.respawn(drop, view, anywhere);
    return drop;
  }

  private respawn(drop: Drop, view: Phaser.Geom.Rectangle, anywhere = false): void {
    drop.speed = FALL * (0.85 + Math.random() * 0.3);
    drop.land = view.y + Math.random() * (view.height + 24);
    drop.y = anywhere ? view.y + Math.random() * view.height - 20 : view.y - 10 - Math.random() * 40;
    drop.x = view.x + Math.random() * (view.width + 40);
    if (drop.y > drop.land) drop.y = drop.land - 20;
    drop.image.setAlpha(0.55 + Math.random() * 0.35);
  }

  private splash(x: number, y: number, time: number): void {
    if (this.splashes.length > 60) return;
    const ring = this.water.has(`${Math.floor(x / this.tile)},${Math.floor(y / this.tile)}`);
    const image = ring
      ? this.keep(this.scene.add.image(Math.round(x), Math.round(y), RING[0]).setDepth(RING_DEPTH).setAlpha(RING_ALPHA[0]))
      : this.keep(this.scene.add.image(Math.round(x), Math.round(y), SPLASH[0]).setOrigin(0.5, 1).setDepth(y - 6).setAlpha(0.7));
    this.splashes.push({ image, born: time, ring });
  }

  private clearDrops(): void {
    for (const drop of this.drops) drop.image.destroy();
    for (const splash of this.splashes) splash.image.destroy();
    this.drops = [];
    this.splashes = [];
  }

  private clear(): void {
    this.clearDrops();
    this.overcast?.destroy();
    this.overcast = null;
    this.on = false;
  }

  private ensureTextures(): void {
    const textures = this.scene.textures;
    if (!textures.exists(DROP)) {
      const canvas = textures.createCanvas(DROP, 1, DROP_ROWS.length);
      if (canvas) {
        const ctx = canvas.getContext();
        DROP_ROWS.forEach((alpha, y) => {
          ctx.fillStyle = `rgba(214, 234, 246, ${alpha})`;
          ctx.fillRect(0, y, 1, 1);
        });
        canvas.refresh();
      }
    }
    this.stamp(SPLASH, SPLASH_ROWS);
    this.stamp(RING, RING_ROWS);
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
