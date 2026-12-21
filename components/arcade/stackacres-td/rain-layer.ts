import type Phaser from "phaser";
import { DAYLIGHT_DEPTH } from "./daylight-layer";

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

const DROP = "rain-drop";
const SPLASH = ["rain-splash-0", "rain-splash-1", "rain-splash-2"];
/** Drops fall under the daylight tint, so evening darkens the rain with everything else. */
const DROP_DEPTH = DAYLIGHT_DEPTH - 2;
const OVERCAST_DEPTH = DAYLIGHT_DEPTH - 3;
/** Map px a second. A light slant to the left, as if a breeze carries it. */
const FALL = 230;
const DRIFT = -38;
/** One drop for this many square map px of view, up to a cap. */
const VIEW_PER_DROP = 360;
const MAX_DROPS = 320;
const SPLASH_FRAME_MS = 70;

/** A falling streak, pale at its tail and brightest at its head. */
const DROP_ROWS = [0.2, 0.36, 0.52, 0.66, 0.8, 0.9];
/** A splash: a dot, then a small ring opening, then its last flecks. */
const SPLASH_ROWS: readonly (readonly string[])[] = [
  ["..#..", ".#.#."],
  [".#.#.", "#...#"],
  ["#...#", "....."],
];

interface Drop {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  /** Where on the ground this one lands. */
  land: number;
  speed: number;
}

interface Splash {
  image: Phaser.GameObjects.Image;
  born: number;
}

/**
 * A rainy day outdoors: streaks falling at a slant across the view, each landing in a small splash on the
 * ground, under a grey overcast. Drops live in map space inside the camera's view and are recycled from
 * above it, so the count stays fixed however far he walks. Under prefers-reduced-motion only the overcast
 * shows.
 */
export class RainLayer {
  private drops: Drop[] = [];
  private splashes: Splash[] = [];
  private overcast: Phaser.GameObjects.Rectangle | null = null;
  private on = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
  ) {}

  /** Called on entering an area (whose objects were just cleared) and when the weather changes. */
  build(rainy: boolean, indoor: boolean, mapWidth: number, mapHeight: number): void {
    this.clear();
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
      const frame = Math.floor((time - splash.born) / SPLASH_FRAME_MS);
      if (frame >= SPLASH.length) {
        splash.image.destroy();
        this.splashes.splice(i, 1);
      } else {
        splash.image.setTexture(SPLASH[frame]);
      }
    }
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
    // A new drop starts somewhere above its landing spot, within the view's width (allowing for the drift).
    drop.y = anywhere ? view.y + Math.random() * view.height - 20 : view.y - 10 - Math.random() * 40;
    drop.x = view.x + Math.random() * (view.width + 40);
    if (drop.y > drop.land) drop.y = drop.land - 20;
    drop.image.setAlpha(0.55 + Math.random() * 0.35);
  }

  private splash(x: number, y: number, time: number): void {
    if (this.splashes.length > 60) return;
    const image = this.keep(this.scene.add.image(Math.round(x), Math.round(y), SPLASH[0]).setOrigin(0.5, 1).setDepth(y - 6).setAlpha(0.7));
    this.splashes.push({ image, born: time });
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

  /** The drop and splash pictures, a few pixels each, painted once. */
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
    SPLASH.forEach((key, i) => {
      if (textures.exists(key)) return;
      const rows = SPLASH_ROWS[i];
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
