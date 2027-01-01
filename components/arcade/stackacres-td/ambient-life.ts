import Phaser from "phaser4";
import {
  BIRD_EVERY,
  BUTTERFLIES,
  FIREFLIES,
  FISH_EVERY,
  LEAF_EVERY,
  activeCritters,
  between,
  fireflyAlpha,
  fishFrame,
  leafFall,
  mistAt,
  nearbyTile,
  tileId,
  type Tile,
  wispAlpha,
} from "@/lib/stackacres-td/ambient";
import { footClear, wildlifeStep, type Grid, type Point } from "@/lib/stackacres-td/movement";
import { gustAt } from "@/lib/stackacres-td/wind";
import { fishFrame as catchFrame } from "@/lib/stackacres-td/fish-catch";
import { easedTowards } from "@/lib/stackacres-td/daylight";
import { frostLying, insectsAbout, leafFallRate, leafTint, mistiness, type Sky } from "@/lib/stackacres-td/sky";
import { DAYLIGHT_DEPTH } from "./daylight-layer";
import { SHADOW_SMOOTHNESS, sortAt } from "./depth";
import { newHeading, turned, type Heading } from "@/lib/stackacres/quarry-view";
import { QUARRY_MAP, quarryFrame, quarryKind } from "./quarry-frames";
import { SPRITES } from "@/lib/stackacres/hunt-sprites";
import type { QuarrySpecies } from "@/lib/stackacres/hunting";

export interface AmbientSpec {
  meadow: [number, number][];
  pond: [number, number][];
  canopies: { x: number; y: number }[];
}

const TILE = 16;
const FLYER_DEPTH = 8_400;
const BIRD_DEPTH = 8_600;
const WATER_DEPTH = -9;
const GROUND_SHADOW_DEPTH = -8;
const CRITTERS = "critters";
const BUTTERFLY_KINDS = ["1", "2", "3", "4", "5", "6"] as const;
const BUTTERFLY_FRAMES = 4;
const BIRD_FRAMES = 6;
const LEAF_FRAMES = 15;
const MAX_LEAVES = 6;
const STORM_LEAF_BLOW = -1.6;
/** How long the day fliers take to come out or slip away, so dusk and a shower do not blink them off. */
const FLIERS_FADE_MS = 1800;
const MIST = "mist-wisp";
const MIST_WISPS = 9;
const MIST_W = 72;
const MIST_H = 14;
const MIST_ALPHA = 0.5;
/** With no water in view a wisp looks again this soon, and does not lie out a whole life somewhere unseen. */
const MIST_RETRY_MS = 600;
const MIST_DRIFT = 5;
const MIST_LIFE_MS = [9_000, 15_000] as const;
const FROST_GLINTS = 26;
const FROST_ALPHA = 0.9;
const FROST_LIFE_MS = [1_400, 3_600] as const;
/** On the grass and under everything that stands on it. */
const FROST_DEPTH = -4.4;
/** The fish shadows in the water: how big, and how many swim together. */
const SHOALS = [
  { size: 0.55, count: 3 },
  { size: 0.8, count: 1 },
  { size: 0.6, count: 2 },
  { size: 1, count: 1 },
] as const;
/** Their outlines, out of common/fish.png: a trout's and a bass's. */
const SHADOW_SHAPES = [catchFrame("trout"), catchFrame("bass")] as const;

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

interface Wanderer {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  target: Tile | null;
  restUntil: number;
  seed: number;
  /** Set while no tile near the view will have it: when to look for one again. */
  recallAfter?: number;
}

/** How long a critter with nowhere near the view waits before looking again. It is off screen the whole time. */
const RECALL_RETRY_MS = 250;

interface Wildlife {
  image: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  species: QuarrySpecies;
  x: number;
  y: number;
  target: Point | null;
  restUntil: number;
  distance: number;
  heading: Heading;
}

export class AmbientLife {
  private meadow = new Set<string>();
  private meadowTiles: Tile[] = [];
  private pond = new Set<string>();
  private pondTiles: Tile[] = [];
  private canopies: { x: number; y: number }[] = [];
  private butterflies: Wanderer[] = [];
  private fireflies: (Wanderer & { on: number; off: number })[] = [];
  private dragonfly: (Wanderer & { darting: boolean }) | null = null;
  private bird: { image: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; x: number; y: number; vx: number; born: number } | null = null;
  private nextBird = 0;
  private fish: { image: Phaser.GameObjects.Image; born: number } | null = null;
  private nextFish = 0;
  private leaves: { image: Phaser.GameObjects.Image; x: number; y: number; drop: number; born: number }[] = [];
  private nextLeaf = 0;
  private shoals: { swimmer: Wanderer; dx: number; dy: number }[][] = [];
  private wildlife: Wildlife[] = [];
  private mist: { image: Phaser.GameObjects.Image; x: number; y: number; born: number; life: number }[] = [];
  /** How far out the butterflies, the dragonfly and the fireflies are, from 0 to 1. */
  private fliers = { butterflies: 0, dragonfly: 0, fireflies: 0 };
  private frost: { image: Phaser.GameObjects.Rectangle; born: number; life: number }[] = [];
  /** How often leaves come down beside an ordinary day: more in autumn, few in winter. */
  private leafRate = 1;
  /** How many butterflies and fireflies this season has beside an ordinary count. Counted when they first come out. */
  private about = { butterflies: 1, fireflies: 1 };
  private leafTint: number | null = null;
  /** How far a storm carries a leaf sideways for each pixel it falls: the way the rain is driven. */
  private leafBlow = 0;
  private wildlifeShown = true;
  private lastTime = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
    private readonly fishOpacity: (x: number, y: number) => number,
  ) {}

  build(spec: AmbientSpec): void {
    this.meadowTiles = spec.meadow;
    this.meadow = new Set(spec.meadow.map(tileId));
    this.pondTiles = spec.pond;
    this.pond = new Set(spec.pond.map(tileId));
    this.canopies = spec.canopies;
    this.butterflies = [];
    this.fireflies = [];
    this.dragonfly = null;
    this.bird = null;
    this.fish = null;
    this.shoals = [];
    this.leaves = [];
    this.wildlife = [];
    this.mist = [];
    this.frost = [];
    this.fliers = { butterflies: 0, dragonfly: 0, fireflies: 0 };
  }

  /** How to tell grass from a path, a roof or water: only the map knows what is underfoot. */
  setGrass(grassAt: (x: number, y: number) => boolean): void {
    this.grassAt = grassAt;
  }

  private grassAt: (x: number, y: number) => boolean = () => false;

  /** The passing animals keep out of the way of a hunt, so the band is the only one about. */
  setWildlifeShown(on: boolean): void {
    this.wildlifeShown = on;
  }

  /** `weather` is the day's: whether anything is falling, what the forecast calls it, and the season. */
  update(
    time: number,
    hour: number,
    reducedMotion: boolean,
    view: Phaser.Geom.Rectangle,
    field?: Grid,
    weather: { rainy: boolean; sky: Sky; season: number } = { rainy: false, sky: "fair", season: 0 },
  ): void {
    const delta = Math.min(100, time - this.lastTime);
    this.lastTime = time;
    const { rainy, sky, season } = weather;
    const active = reducedMotion ? new Set() : activeCritters(hour, rainy, season);
    this.leafRate = leafFallRate(season, sky);
    this.about = insectsAbout(season);
    this.leafTint = leafTint(season);
    this.leafBlow = sky === "storm" ? STORM_LEAF_BLOW : 0;

    this.updateButterflies(time, delta, active.has("butterflies"), view);
    this.updateDragonfly(time, delta, active.has("dragonfly"), view);
    this.updateFireflies(time, delta, active.has("fireflies"), view);
    this.updateBird(time, delta, active.has("birds"), view);
    this.updateFish(time, active.has("fish"));
    this.updateShoals(time, delta, !reducedMotion, view);
    this.updateLeaves(time, active.has("leaves"), view);
    this.updateMist(time, delta, reducedMotion ? 0 : mistAt(hour, rainy) * mistiness(season), view);
    this.updateFrost(time, frostLying(sky, hour), reducedMotion, view);
    if (field) this.updateWildlife(time, delta, reducedMotion, field);
  }

  private wanderer(tiles: Tile[], frame: string, seed: number, view: Phaser.Geom.Rectangle, atlas = "common"): Wanderer {
    const [x, y] = this.tileNear(tiles, view, false);
    const image = this.keep(this.scene.add.image(x, y, atlas, frame).setOrigin(0, 0));
    return { image, x, y, target: null, restUntil: 0, seed };
  }

  /** The centre of a random tile in view (or, `offscreen`, in the 40px ring just outside it); any tile when none is.
   *  Counts first and then picks, with no lists made: a critter with nowhere near the view asks every frame. */
  private tileNear(tiles: Tile[], view: Phaser.Geom.Rectangle, offscreen: boolean): [number, number] {
    const inside = (x: number, y: number, pad: number) =>
      x >= view.x - pad && x <= view.right + pad && y >= view.y - pad && y <= view.bottom + pad;
    const fits = (t: Tile) => {
      const x = t[0] * TILE + 8;
      const y = t[1] * TILE + 8;
      return offscreen ? inside(x, y, 40) && !inside(x, y, 0) : inside(x, y, 0);
    };
    let fitting = 0;
    for (const tile of tiles) if (fits(tile)) fitting += 1;
    let pick = Math.floor(Math.random() * (fitting > 0 ? fitting : tiles.length));
    for (const tile of tiles) {
      if (fitting > 0 && !fits(tile)) continue;
      if (pick === 0) return [tile[0] * TILE + 8, tile[1] * TILE + 8];
      pick -= 1;
    }
    const last = tiles[tiles.length - 1];
    return [last[0] * TILE + 8, last[1] * TILE + 8];
  }

  private recall(w: Wanderer, tiles: Tile[], view: Phaser.Geom.Rectangle): void {
    const far = () => w.x < view.x - 96 || w.x > view.right + 96 || w.y < view.y - 96 || w.y > view.bottom + 96;
    if (!far()) return;
    // Nowhere near the view to come back to: it is out of sight wherever it is, so look again in a moment and not
    // on every frame. Measured at 4 butterflies x 30 frames a second, each scanning every meadow tile.
    if (this.lastTime < (w.recallAfter ?? 0)) return;
    [w.x, w.y] = this.tileNear(tiles, view, true);
    w.target = null;
    w.recallAfter = far() ? this.lastTime + RECALL_RETRY_MS : 0;
  }

  private stepToward(w: Wanderer, allowed: ReadonlySet<string>, reach: number, speed: number, delta: number): boolean {
    if (!w.target) w.target = nearbyTile(allowed, [Math.floor(w.x / TILE), Math.floor(w.y / TILE)], reach, Math.random);
    if (!w.target) return true;
    const gx = w.target[0] * TILE + 8;
    const gy = w.target[1] * TILE + 8;
    const dx = gx - w.x;
    const dy = gy - w.y;
    const dist = Math.hypot(dx, dy);
    const step = (speed * delta) / 1000;
    if (dist <= step) {
      w.x = gx;
      w.y = gy;
      w.target = null;
      return true;
    }
    w.x += (dx / dist) * step;
    w.y += (dy / dist) * step;
    if (Math.abs(dx) > 0.5) w.image.setFlipX(dx < 0);
    return false;
  }

  private updateWildlife(time: number, delta: number, still: boolean, grid: Grid): void {
    if (!this.wildlife.length) {
      const sites = [
        ["deer", 232, 168], ["rabbit", 216, 368], ["deer", 568, 392], ["rabbit", 904, 264],
        ["squirrel", 264, 232], ["turkey", 600, 248], ["pheasant", 872, 392], ["fox", 344, 456], ["squirrel", 792, 152],
      ] as const;
      for (const [species, x, y] of sites) {
        const image = this.keep(this.scene.add.image(x, y, QUARRY_MAP, `${quarryKind(species, "plain")}/graze0`).setOrigin(0.5, 1));
        const shadow = this.keep(this.scene.add.ellipse(x, y + 1, SPRITES[quarryKind(species, "plain")].w * 0.14, 4, 0x140c1c, 0.25).setSmoothness(SHADOW_SMOOTHNESS));
        this.wildlife.push({ image, shadow, species, x, y, target: null, restUntil: time + Math.random() * 2000, distance: 0, heading: newHeading() });
      }
    }
    for (const a of this.wildlife) {
      const open = this.wildlifeShown && footClear(grid, a);
      a.image.setVisible(open);
      a.shadow.setVisible(open);
      if (!open) continue;
      if (!still && time >= a.restUntil) {
        a.target ??= wildlifeStep(grid, a, Math.random);
        const dx = a.target.x - a.x;
        const dy = a.target.y - a.y;
        const remaining = Math.hypot(dx, dy);
        const step = Math.min(remaining, delta * (a.species === "deer" ? 0.022 : 0.032));
        const x = a.x + dx * step / (remaining || 1);
        const y = a.y + dy * step / (remaining || 1);
        const safe = footClear(grid, { x, y });
        if (safe) {
          turned(a.heading, x - a.x, y - a.y, delta);
          a.x = x;
          a.y = y;
          a.distance += step;
          if (Math.abs(dx) > 0.1) a.image.setFlipX(dx < 0);
        }
        if (!safe || step >= remaining) {
          a.restUntil = time + 1200 + Math.random() * 2600;
          a.target = null;
        }
      }
      const kind = quarryKind(a.species, "plain");
      const anim = still ? "look" : a.target ? "walk" : "graze";
      a.image.setFrame(quarryFrame(kind, anim, time + a.x, a.distance, a.heading.view));
      a.shadow.setScale(anim === "walk" && a.heading.view !== "side" ? 0.55 : 1, 1);
      sortAt(a.image.setPosition(Math.round(a.x), Math.round(a.y)), a.y);
      sortAt(a.shadow.setPosition(a.x, a.y + 1), a.y - 1);
    }
  }

  private place(image: Phaser.GameObjects.Image, x: number, y: number): void {
    image.setPosition(Math.round(x) - Math.floor(image.width / 2), Math.round(y) - image.height);
  }

  private updateButterflies(time: number, delta: number, on: boolean, view: Phaser.Geom.Rectangle): void {
    if (on && this.butterflies.length === 0 && this.meadowTiles.length > 0) {
      for (let i = 0; i < Math.round(BUTTERFLIES * this.about.butterflies); i++) {
        const kind = BUTTERFLY_KINDS[i % BUTTERFLY_KINDS.length];
        this.butterflies.push(this.wanderer(this.meadowTiles, `butterfly_${kind}_0`, i * 2.3, view, CRITTERS));
        this.butterflies[i].image.setDepth(FLYER_DEPTH).setData("kind", kind);
      }
    }
    const out = (this.fliers.butterflies = easedTowards(this.fliers.butterflies, on, delta, FLIERS_FADE_MS));
    this.butterflies.forEach((b, i) => {
      b.image.setVisible(out > 0).setAlpha(out);
      if (out <= 0) return;
      const kind = b.image.getData("kind") as string;
      this.recall(b, this.meadowTiles, view);
      const resting = time < b.restUntil;
      if (!resting && this.stepToward(b, this.meadow, 3, 11, delta) && Math.random() < 0.35) {
        b.restUntil = time + 700 + Math.random() * 1500;
      }
      const frame = resting ? (Math.floor(time / 600) % 2) * 2 : Math.floor(time / 110 + i) % BUTTERFLY_FRAMES;
      b.image.setFrame(`butterfly_${kind}_${frame}`);
      const flutter = resting ? 0 : Math.round(Math.sin(time / 160 + b.seed) * 1.5);
      this.place(b.image, b.x, b.y + flutter - 6);
    });
  }

  private updateDragonfly(time: number, delta: number, on: boolean, view: Phaser.Geom.Rectangle): void {
    if (on && !this.dragonfly && this.pondTiles.length > 0) {
      const w = this.wanderer(this.pondTiles, "dragonfly_0", 5.1, view);
      w.image.setDepth(FLYER_DEPTH);
      this.dragonfly = { ...w, darting: false };
    }
    const d = this.dragonfly;
    if (!d) return;
    const out = (this.fliers.dragonfly = easedTowards(this.fliers.dragonfly, on, delta, FLIERS_FADE_MS));
    d.image.setVisible(out > 0).setAlpha(out);
    if (out <= 0) return;
    if (!d.darting && time >= d.restUntil) d.darting = true;
    if (d.darting && this.stepToward(d, this.pond, 4, 70, delta)) {
      d.darting = false;
      d.restUntil = time + 600 + Math.random() * 1400;
    }
    const jitter = d.darting ? 0 : Math.round(Math.sin(time / 90) * 0.8);
    d.image.setFrame(`dragonfly_${Math.floor(time / 45) % 2}`);
    this.place(d.image, d.x + jitter, d.y - 4);
  }

  private updateFireflies(time: number, delta: number, on: boolean, view: Phaser.Geom.Rectangle): void {
    if (on && this.fireflies.length === 0 && this.meadowTiles.length > 0) {
      for (let i = 0; i < Math.round(FIREFLIES * this.about.fireflies); i++) {
        const w = this.wanderer(this.meadowTiles, "firefly", i * 1.9, view);
        w.image.setDepth(DAYLIGHT_DEPTH + 2).setBlendMode(Phaser.BlendModes.ADD);
        this.fireflies.push({ ...w, on: 900 + Math.random() * 700, off: 1200 + Math.random() * 1800 });
      }
    }
    const out = (this.fliers.fireflies = easedTowards(this.fliers.fireflies, on, delta, FLIERS_FADE_MS));
    for (const f of this.fireflies) {
      f.image.setVisible(out > 0);
      if (out <= 0) continue;
      this.recall(f, this.meadowTiles, view);
      this.stepToward(f, this.meadow, 2, 4, delta);
      f.image.setAlpha(fireflyAlpha(time + f.seed * 1000, f.on, f.off) * out);
      this.place(f.image, f.x, f.y + Math.round(Math.sin(time / 700 + f.seed) * 2) - 8);
    }
  }

  /** Wisps lying on the pond at first light. Each swells and thins where it is, then starts again somewhere in view. */
  private updateMist(time: number, delta: number, thick: number, view: Phaser.Geom.Rectangle): void {
    if (thick <= 0 || this.pondTiles.length === 0) {
      for (const wisp of this.mist) wisp.image.setVisible(false);
      return;
    }
    if (this.mist.length === 0) {
      this.ensureMistTexture();
      for (let i = 0; i < MIST_WISPS; i++) {
        const image = this.keep(this.scene.add.image(0, 0, MIST).setAlpha(0));
        // Spread through their lives, so they do not all swell together.
        this.mist.push({ image, x: 0, y: 0, born: time - 1, life: (i + 1) / (MIST_WISPS + 1) });
      }
    }
    for (const wisp of this.mist) {
      if (time - wisp.born >= wisp.life) {
        const fresh = wisp.life <= 1;
        [wisp.x, wisp.y] = this.tileNear(this.pondTiles, view, false);
        const seen = wisp.x >= view.x && wisp.x <= view.right && wisp.y >= view.y && wisp.y <= view.bottom;
        wisp.life = seen ? between(MIST_LIFE_MS, Math.random) : MIST_RETRY_MS;
        wisp.born = fresh && seen ? time - wisp.life * Math.random() : time;
        wisp.image.setFlipX(Math.random() < 0.5).setDepth(wisp.y + TILE);
      }
      wisp.x += (MIST_DRIFT * delta) / 1000;
      wisp.image
        .setVisible(true)
        .setPosition(Math.round(wisp.x), Math.round(wisp.y))
        .setAlpha(MIST_ALPHA * thick * wispAlpha(time - wisp.born, wisp.life));
    }
  }

  /** Frost on the grass of a cold morning: points of white that catch the light and let it go, each in its own time.
   *  They are still enough to stay with reduced motion, where they simply lie lit. */
  private updateFrost(time: number, lying: number, reducedMotion: boolean, view: Phaser.Geom.Rectangle): void {
    if (lying <= 0) {
      for (const glint of this.frost) glint.image.setVisible(false);
      return;
    }
    if (this.frost.length === 0) {
      for (let i = 0; i < FROST_GLINTS; i++) {
        const image = this.keep(this.scene.add.rectangle(0, 0, 1, 1, 0xf2f8ff).setDepth(FROST_DEPTH).setAlpha(0));
        this.frost.push({ image, born: time - i * 200, life: 1 });
      }
    }
    for (const glint of this.frost) {
      if (time - glint.born >= glint.life) {
        // Somewhere in view, kept only if it is grass: a miss waits out a short life unseen and tries again.
        const x = Math.floor(view.x + Math.random() * view.width);
        const y = Math.floor(view.y + Math.random() * view.height);
        const onGrass = this.grassAt(x, y);
        glint.image.setPosition(x, y).setVisible(onGrass);
        glint.life = onGrass ? between(FROST_LIFE_MS, Math.random) : 300;
        glint.born = time;
      }
      if (!glint.image.visible) continue;
      const lit = reducedMotion ? 0.6 : wispAlpha(time - glint.born, glint.life);
      glint.image.setAlpha(FROST_ALPHA * lying * lit);
    }
  }

  private ensureMistTexture(): void {
    if (this.scene.textures.exists(MIST)) return;
    const canvas = this.scene.textures.createCanvas(MIST, MIST_W, MIST_H);
    if (!canvas) return;
    const ctx = canvas.getContext();
    const image = ctx.createImageData(MIST_W, MIST_H);
    for (let y = 0; y < MIST_H; y += 1) {
      for (let x = 0; x < MIST_W; x += 1) {
        const far = Math.hypot((x + 0.5) / (MIST_W / 2) - 1, (y + 0.5) / (MIST_H / 2) - 1);
        // Three flat bands, like the cloud shade: pixel art, not a blur.
        const band = Math.ceil(Math.max(0, 1 - far) * 3) / 3;
        const p = (y * MIST_W + x) * 4;
        image.data[p] = 232;
        image.data[p + 1] = 240;
        image.data[p + 2] = 255;
        image.data[p + 3] = Math.round(band * 255);
      }
    }
    ctx.putImageData(image, 0, 0);
    canvas.refresh();
  }

  private updateBird(time: number, delta: number, on: boolean, view: Phaser.Geom.Rectangle): void {
    if (this.bird) {
      const b = this.bird;
      b.x += (b.vx * delta) / 1000;
      const gone = b.vx > 0 ? b.x > view.right + 16 : b.x < view.x - 16;
      if (gone || !on) {
        b.image.destroy();
        b.shadow.destroy();
        this.bird = null;
        this.nextBird = time + between(BIRD_EVERY, Math.random);
        return;
      }
      b.image.setFrame(`bird_${Math.floor((time - b.born) / 110) % BIRD_FRAMES}`);
      this.place(b.image, b.x, b.y + Math.round(Math.sin((time - b.born) / 300) * 1.5));
      this.place(b.shadow, b.x + 8, b.y + 26);
      return;
    }
    if (!on || time < this.nextBird) return;
    if (this.nextBird === 0) {
      this.nextBird = time + between(BIRD_EVERY, Math.random);
      return;
    }
    const rows = this.meadowTiles.map(([, ty]) => ty * TILE + 8).filter((y) => y > view.y + 12 && y < view.bottom - 30);
    if (rows.length === 0) {
      this.nextBird = time + between(BIRD_EVERY, Math.random);
      return;
    }
    const east = Math.random() < 0.5;
    const y = rows[Math.floor(Math.random() * rows.length)];
    const x = east ? view.x - 12 : view.right + 12;
    const image = this.keep(this.scene.add.image(x, y, CRITTERS, "bird_0").setOrigin(0, 0).setDepth(BIRD_DEPTH).setFlipX(!east));
    const shadow = this.keep(this.scene.add.image(x, y, "common", "bird_shadow").setOrigin(0, 0).setDepth(GROUND_SHADOW_DEPTH));
    this.bird = { image, shadow, x, y, vx: east ? 46 : -46, born: time };
  }

  /**
   * Dark shapes under the water, in ones, twos and threes: there are fish down there, and this is the
   * first place it shows. They keep to the pond's own tiles and never leave the player's view empty for long.
   */
  private updateShoals(time: number, delta: number, on: boolean, view: Phaser.Geom.Rectangle): void {
    if (on && this.shoals.length === 0 && this.pondTiles.length > 0) {
      this.shoals = SHOALS.map(({ size, count }) => {
        const [x, y] = this.tileNear(this.pondTiles, view, false);
        return Array.from({ length: count }, (_, i) => {
          const image = this.keep(
            this.scene.add
              .image(x, y, "fish", i % 2 === 0 ? SHADOW_SHAPES[0] : SHADOW_SHAPES[1])
              .setTint(0x0c3350).setTintMode(Phaser.TintModes.FILL)
              .setScale(size)
              .setDepth(WATER_DEPTH),
          );
          return { swimmer: { image, x, y, target: null, restUntil: 0, seed: i * 1.7 }, dx: -i * 9, dy: (i % 2) * 7 - i };
        });
      });
    }
    this.shoals.forEach((shoal, n) => {
      const lead = shoal[0].swimmer;
      if (on) {
        this.recall(lead, this.pondTiles, view);
        if (time >= lead.restUntil && this.stepToward(lead, this.pond, 4, 9 + n * 2, delta) && Math.random() < 0.4) {
          lead.restUntil = time + 500 + Math.random() * 1800;
        }
      }
      const heading = lead.image.flipX ? -1 : 1;
      for (const { swimmer, dx, dy } of shoal) {
        const x = lead.x + dx * heading;
        const y = lead.y + dy + Math.sin(time / 800 + swimmer.seed) * 1.5;
        const wet = this.pond.has(tileId([Math.floor(x / TILE), Math.floor(y / TILE)]));
        swimmer.image.setVisible(on && wet).setAlpha(this.fishOpacity(x, y)).setFlipX(heading < 0).setPosition(Math.round(x), Math.round(y));
      }
    });
  }

  private updateFish(time: number, on: boolean): void {
    if (this.fish) {
      const frame = fishFrame(time - this.fish.born, 5);
      if (frame === null || !on) {
        this.fish.image.destroy();
        this.fish = null;
        this.nextFish = time + between(FISH_EVERY, Math.random);
      } else {
        this.fish.image.setFrame(`fish_${frame}`);
      }
      return;
    }
    if (!on || this.pondTiles.length === 0) return;
    if (this.nextFish === 0) {
      this.nextFish = time + between(FISH_EVERY, Math.random);
      return;
    }
    if (time < this.nextFish) return;
    const [tx, ty] = this.pondTiles[Math.floor(Math.random() * this.pondTiles.length)];
    const image = this.keep(this.scene.add.image(tx * TILE + 3, ty * TILE + 4, "common", "fish_0").setOrigin(0, 0).setDepth(WATER_DEPTH));
    this.fish = { image, born: time };
  }

  private updateLeaves(time: number, on: boolean, view: Phaser.Geom.Rectangle): void {
    this.leaves = this.leaves.filter((leaf) => {
      const fall = leafFall(time - leaf.born, leaf.drop);
      if (fall.landed && fall.alpha === 0) {
        leaf.image.destroy();
        return false;
      }
      if (!fall.landed) leaf.image.setFrame(`leaf_${Math.floor((time - leaf.born) / 90) % LEAF_FRAMES}`);
      leaf.image.setPosition(leaf.x + fall.dx + Math.round(fall.dy * this.leafBlow), leaf.y + fall.dy).setAlpha(fall.alpha).setVisible(on);
      return true;
    });
    if (!on || time < this.nextLeaf || this.leaves.length >= MAX_LEAVES) return;
    const near = this.canopies.filter((c) => c.x > view.x - 24 && c.x < view.right + 24 && c.y > view.y - 24 && c.y < view.bottom + 24);
    if (near.length === 0) {
      this.nextLeaf = time + between(LEAF_EVERY, Math.random) / this.leafRate;
      return;
    }
    const canopy = near[Math.floor(Math.random() * near.length)];
    const x = canopy.x + Math.round((Math.random() - 0.5) * 20);
    const y = canopy.y + Math.round((Math.random() - 0.5) * 10);
    const image = this.keep(this.scene.add.image(x, y, CRITTERS, "leaf_0").setOrigin(0, 0).setDepth(canopy.y + 28));
    if (this.leafTint !== null) image.setTint(this.leafTint);
    this.leaves.push({ image, x, y, drop: 16 + Math.round(Math.random() * 14), born: time });
    const gusty = gustAt(time, canopy.x) > 0.5;
    this.nextLeaf = time + (between(LEAF_EVERY, Math.random) * (gusty ? 0.35 : 1)) / this.leafRate;
  }
}
