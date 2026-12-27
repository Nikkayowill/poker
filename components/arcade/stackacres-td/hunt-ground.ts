import type Phaser from "phaser";
import { footClear, findPath, lineClear, type Grid, type Point } from "@/lib/stackacres-td/movement";
import {
  LOOK_AT,
  PICKED_OUT,
  SENSES,
  drawable,
  newBand,
  stalkScore,
  stepBand,
  tracksAlong,
  type Band,
  type BandAnimal,
  type BandSurroundings,
  type Track,
} from "@/lib/stackacres/hunt-band";
import type { HuntingWeapon, QuarrySpecies } from "@/lib/stackacres/hunting";
import { SHADOW_SMOOTHNESS, sortAt } from "./depth";
import { ensureQuarrySheet, quarryFrame, type QuarryLook } from "./quarry-frames";
import { rigOriginX } from "./quarry-rig";

/**
 * The stalk on the map: lib/stackacres/hunt-band.ts moves the animals, this draws
 * them among the trees, with their tracks, the wind and how much noise he makes.
 *
 * Everything a player needs to know is in the world rather than on a meter: a
 * head comes up, leaves go by on the wind, and a ring spreads from each footfall
 * as far as it can be heard. Nothing here decides a rule.
 */

/** What the hunt is asking of him now, for the line of help at the top of the screen. */
export type StalkCue = "trail" | "closer" | "still" | "wind" | "draw" | "off" | "charge" | "again";

export interface HuntGroundOptions {
  readonly species: QuarrySpecies;
  readonly weapon: HuntingWeapon;
  readonly raining: boolean;
  readonly onCue: (cue: StalkCue) => void;
  /** They have gone for good. */
  readonly onLost: (charged: boolean) => void;
}

const OVER = 9_990;
const LEAVES = 9;
const RING_MS = 620;
const CUE_HOLD_MS = 650;
/** Long enough to be a walk through the woods, short enough to be one go. In map px, along the path. */
const TRAIL = { short: 340, long: 720 };

interface Drawn {
  readonly animal: BandAnimal;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Ellipse;
  /** 0 while the woods hide it, 1 once he can make it out. */
  shown: number;
  covered: number;
  wasX: number;
  wasY: number;
}

export class HuntGround {
  readonly band: Band;
  private readonly drawn: Drawn[];
  private prints: Phaser.GameObjects.Image[] = [];
  private readonly over: Phaser.GameObjects.Graphics;
  private readonly under: Phaser.GameObjects.Graphics;
  private readonly leaves: { image: Phaser.GameObjects.Image; x: number; y: number; spin: number }[] = [];
  private rings: { x: number; y: number; reach: number; born: number }[] = [];
  private nextRing = 0;
  private cue: StalkCue | null = null;
  private cueUntil = 0;
  private charged = false;
  /** The animal he could draw on now. */
  near: BandAnimal | null = null;

  private constructor(
    private readonly scene: Phaser.Scene,
    private readonly grid: Grid,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
    private readonly options: HuntGroundOptions,
    band: Band,
    /** The prints they leave if they are put up, from where they fed to where they settle. */
    private readonly onward: Track[],
  ) {
    this.band = band;
    this.under = keep(scene.add.graphics().setDepth(-2));
    this.over = keep(scene.add.graphics().setDepth(OVER));
    this.layPrints();
    this.drawn = band.animals.map((animal) => {
      const look: QuarryLook = animal.young ? "young" : animal.antlers ? "antlers" : "plain";
      const sprite = keep(scene.add.sprite(animal.x, animal.y, ensureQuarrySheet(scene, animal.species, look), "graze_0"));
      const width = (animal.species === "rabbit" ? 13 : 26) * (animal.young ? 0.65 : 1);
      const shadow = keep(scene.add.ellipse(animal.x, animal.y, width, width * 0.28, 0x140c1c, 0.3).setSmoothness(SHADOW_SMOOTHNESS));
      sprite.setAlpha(0);
      return { animal, sprite, shadow, shown: 0, covered: 0, wasX: animal.x, wasY: animal.y };
    });
    const view = scene.cameras.main.worldView;
    for (let i = 0; i < LEAVES; i++) {
      this.leaves.push({
        image: keep(scene.add.image(0, 0, leafTexture(scene)).setDepth(OVER - 1).setAlpha(0.85)),
        x: view.x + Math.random() * view.width,
        y: view.y + Math.random() * view.height,
        spin: Math.random() * 6,
      });
    }
  }

  private layPrints(): void {
    for (const print of this.prints) print.destroy();
    this.prints = this.band.tracks.map((track) =>
      this.keep(
        this.scene.add
          .image(Math.round(track.x), Math.round(track.y), printTexture(this.scene, this.options.species, track.sign))
          .setDepth(-3)
          .setRotation(Math.round(track.angle / (Math.PI / 4)) * (Math.PI / 4))
          .setAlpha(0),
      ),
    );
  }

  /** Lays a trail from the farmer to a band somewhere in these woods, or null where there is no room for one. */
  static begin(
    scene: Phaser.Scene,
    grid: Grid,
    keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
    farmer: Point,
    options: HuntGroundOptions,
    random: () => number = Math.random,
  ): HuntGround | null {
    const open = (x: number, y: number) => footClear(grid, { x, y });
    const roomy = (p: Point) => open(p.x, p.y) && [[26, 0], [-26, 0], [0, 20], [0, -20]].filter(([dx, dy]) => open(p.x + dx, p.y + dy)).length >= 3;
    const width = grid.width * grid.tile;
    const height = grid.height * grid.tile;
    const find = (min: number, max: number, from: Point, clear?: Point): { at: Point; path: Point[] } | null => {
      for (let tries = 0; tries < 220; tries++) {
        const at = { x: 36 + random() * (width - 72), y: 48 + random() * (height - 84) };
        const d = Math.hypot(at.x - from.x, at.y - from.y);
        if (d < min || d > max || !roomy(at)) continue;
        if (clear && Math.hypot(at.x - clear.x, at.y - clear.y) < 110) continue;
        const path = findPath(grid, from, at);
        const end = path[path.length - 1];
        if (end && Math.hypot(end.x - at.x, end.y - at.y) < 12) return { at, path };
      }
      return null;
    };
    const longOf = (path: Point[], from: Point) => path.reduce((n, p, i) => n + Math.hypot(p.x - (path[i - 1] ?? from).x, p.y - (path[i - 1] ?? from).y), 0);
    // They wandered here by way of somewhere else, so the trail does too. The best of a few tries is a proper walk
    // that ends well away from where he stands.
    let first: { at: Point; path: Point[] } | null = null;
    let best = -Infinity;
    for (let tries = 0; tries < 24 && best < 0; tries++) {
      const bend = find(130, 300, farmer);
      const end = bend && find(130, 400, bend.at, farmer);
      if (!bend || !end) continue;
      const long = longOf([...bend.path, ...end.path], farmer);
      const near = Math.max(0, PICKED_OUT + 60 - Math.hypot(end.at.x - farmer.x, end.at.y - farmer.y));
      const off = -near * 3 - Math.max(0, TRAIL.short - long) - Math.max(0, long - TRAIL.long);
      if (off <= best) continue;
      best = off;
      first = { at: end.at, path: [...bend.path, ...end.path] };
    }
    first ??= find(180, 320, farmer) ?? find(130, 460, farmer);
    if (!first) return null;
    const second = find(130, 300, first.at, farmer);
    const tracks = tracksAlong([farmer, ...first.path], random, options.raining).filter(
      (t) => Math.hypot(t.x - farmer.x, t.y - farmer.y) > 20 && Math.hypot(t.x - first.at.x, t.y - first.at.y) > 44,
    );
    const band = newBand({ species: options.species, spots: second ? [first.at, second.at] : [first.at], tracks, now: scene.time.now, open }, random);
    return new HuntGround(scene, grid, keep, options, band, second ? tracksAlong([first.at, ...second.path], random, false) : []);
  }

  private hidden = (from: Point, to: Point): boolean => !lineClear(this.grid, from, to);

  update(time: number, delta: number, farmer: Point, speed: number, hour: number, reducedMotion: boolean): void {
    const around: BandSurroundings = {
      now: time,
      farmer,
      speed,
      night: hour >= 21 || hour < 5,
      raining: this.options.raining,
      open: (x, y) => footClear(this.grid, { x, y }),
      hidden: this.hidden,
      route: (from, to) => {
        const path = findPath(this.grid, from, to);
        return path.length > 0 ? path : null;
      },
    };
    for (const event of stepBand(this.band, around, delta)) {
      if (event === "charge") {
        this.charged = true;
        this.say("charge", time, 2_400);
        if (!reducedMotion) this.scene.cameras.main.shake(260, 0.006);
      } else if (event === "fled") {
        this.say("off", time, 2_000);
        // Running feet mark the ground deep: every one of these can be read at once.
        this.band.tracks = this.onward;
        this.band.read = this.onward.length;
        this.layPrints();
      }
      else if (event === "settled") this.say("again", time, 2_600);
      else if (event === "gone") {
        this.options.onLost(this.charged);
        return;
      }
    }
    this.near = drawable(this.band, farmer, this.options.weapon, this.hidden);
    this.nextCue(farmer, time);
    this.drawAnimals(time, delta, farmer);
    this.drawTrail(time, reducedMotion);
    this.drawNoise(time, farmer, speed, reducedMotion);
    this.drawWind(delta, farmer, reducedMotion);
  }

  /** How far off the closest of them is. */
  nearest(farmer: Point): number {
    return Math.min(...this.band.animals.map((a) => Math.hypot(a.x - farmer.x, a.y - farmer.y)));
  }

  /** How well he has done if he drew on this one now. */
  score(animal: BandAnimal, farmer: Point): number {
    return stalkScore(this.band, animal, farmer, this.options.weapon);
  }

  /** The animal under a finger, if he is near enough to draw on it. */
  hit(at: Point): BandAnimal | null {
    const { near } = this;
    return near && Math.hypot(at.x - near.x, at.y - (near.y - 12)) < 26 ? near : null;
  }

  private say(cue: StalkCue, time: number, holdMs: number): void {
    if (cue !== this.cue) this.options.onCue(cue);
    this.cue = cue;
    this.cueUntil = time + holdMs;
  }

  private nextCue(farmer: Point, time: number): void {
    if (this.band.phase !== "feeding") return;
    const nearest = this.nearest(farmer);
    // A raised head is news at once. The rest can wait for the last line to have been read.
    const watched = nearest < PICKED_OUT && this.band.animals.some((a) => a.act === "look");
    if (time < this.cueUntil && !(watched && this.cue === "closer")) return;
    let cue: StalkCue = nearest > PICKED_OUT ? "trail" : "closer";
    const smelt = this.band.animals.some((a) => {
      const d = Math.hypot(farmer.x - a.x, farmer.y - a.y) || 1;
      const down = ((a.x - farmer.x) * this.band.wind.x + (a.y - farmer.y) * this.band.wind.y) / d;
      return a.act !== "look" && a.alarm > 0.12 && down > 0.6 && d < SENSES[a.species].scent;
    });
    if (watched) cue = "still";
    else if (smelt) cue = "wind";
    else if (this.near) cue = "draw";
    this.say(cue, time, CUE_HOLD_MS);
  }

  private drawAnimals(time: number, delta: number, farmer: Point): void {
    const g = this.over;
    g.clear();
    for (const d of this.drawn) {
      const { animal: a, sprite } = d;
      const moved = Math.hypot(a.x - d.wasX, a.y - d.wasY);
      d.covered += Math.min(moved, 20);
      d.wasX = a.x;
      d.wasY = a.y;
      const gone = a.act === "gone";
      sprite.setVisible(!gone);
      d.shadow.setVisible(!gone);
      if (gone) continue;
      // It comes out of the trees as he nears it. One he has made out, or one running, stays plain a good way further.
      const reach = PICKED_OUT + (d.shown > 0.5 || a.act === "run" ? 70 : 0);
      const want = Math.hypot(a.x - farmer.x, a.y - farmer.y) < reach ? 1 : 0;
      d.shown = Math.max(0, Math.min(1, d.shown + (want ? delta : -delta) / 420));
      sprite.setAlpha(d.shown);
      d.shadow.setAlpha(0.3 * d.shown);
      if (d.shown === 0) continue;
      const anim = a.act === "run" ? "run" : a.act === "walk" ? "walk" : a.act === "look" ? (a.alarm > LOOK_AT ? "alert" : "look") : "graze";
      sprite.setFrame(quarryFrame(anim, time + a.id * 170, d.covered));
      const origin = rigOriginX(a.species);
      sprite.setFlipX(a.facing < 0).setOrigin(a.facing < 0 ? 1 - origin : origin, 1);
      const x = Math.round(a.x);
      const y = Math.round(a.y);
      sortAt(sprite.setPosition(x, y + 1), a.y);
      sortAt(d.shadow.setPosition(x, y), a.y - 1);

      const top = y - sprite.height * (a.act === "graze" ? 0.62 : 0.94) - 5;
      if (a.alarm > 0.1) {
        // How sure it is, over its head: a little bar that fills and reddens.
        const full = Math.round(13 * a.alarm);
        g.fillStyle(0x2b1d33, 0.9).fillRect(x - 8, top, 17, 5);
        g.fillStyle(a.alarm > 0.7 ? 0xe5553f : a.alarm > LOOK_AT ? 0xf0b541 : 0xf6ead2, 1).fillRect(x - 6, top + 2, Math.max(1, full), 1);
        g.fillRect(x - 6, top + 1, Math.max(1, full), 1);
      } else if (a === this.near) {
        // An arrowhead over the one he would draw on.
        const bob = Math.round(Math.sin(time / 220));
        g.fillStyle(0x2b1d33, 1).fillRect(x - 4, top - 1 + bob, 9, 3).fillRect(x - 3, top + 2 + bob, 7, 1).fillRect(x - 2, top + 3 + bob, 5, 1).fillRect(x - 1, top + 4 + bob, 3, 1);
        g.fillStyle(0xf6d365, 1).fillRect(x - 3, top + bob, 7, 1).fillRect(x - 2, top + 1 + bob, 5, 1).fillRect(x - 1, top + 2 + bob, 3, 1).fillRect(x, top + 3 + bob, 1, 1);
      }
    }
  }

  private drawTrail(time: number, reducedMotion: boolean): void {
    const { read } = this.band;
    this.prints.forEach((print, i) => {
      if (i >= read) return;
      // The freshest ones he can make out catch the light, one after the other, so the way on is plain.
      const lead = i > read - 7;
      const glint = lead && !reducedMotion ? Math.max(0, Math.sin(time / 260 - i * 0.9)) * 0.35 : 0;
      const want = (lead ? 0.6 : 0.42) + glint;
      print.setAlpha(print.alpha + (want - print.alpha) * 0.12);
    });
  }

  /** A ring from his feet, as far as this footfall carries. Standing still makes none. */
  private drawNoise(time: number, farmer: Point, speed: number, reducedMotion: boolean): void {
    const g = this.under;
    g.clear();
    if (speed > 8 && time >= this.nextRing) {
      const reach = SENSES[this.options.species].hearing * Math.min(1.2, speed / 60) ** 2.4 * (this.options.raining ? 0.55 : 1);
      this.rings.push({ x: farmer.x, y: farmer.y, reach, born: time });
      this.nextRing = time + 430;
    }
    this.rings = this.rings.filter((ring) => time - ring.born < RING_MS);
    for (const ring of this.rings) {
      const t = (time - ring.born) / RING_MS;
      const r = reducedMotion ? ring.reach : 6 + (ring.reach - 6) * (1 - (1 - t) * (1 - t));
      g.lineStyle(1, 0xf6ead2, 0.4 * (1 - t));
      g.strokeEllipse(ring.x, ring.y, r * 2, r * 1.5, 40);
    }
    if (this.near && !reducedMotion) {
      g.lineStyle(1, 0xf6d365, 0.7);
      g.strokeEllipse(this.near.x, this.near.y, 34 + Math.sin(time / 200) * 2, 13, 24);
    }
  }

  /** Leaves going over on the wind, the same wind that carries his scent. */
  private drawWind(delta: number, farmer: Point, reducedMotion: boolean): void {
    const view = this.scene.cameras.main.worldView;
    const { wind } = this.band;
    const pace = (22 + 46 * wind.force) * (Math.min(delta, 100) / 1_000);
    this.leaves.forEach((leaf, i) => {
      leaf.spin += delta * 0.004;
      if (!reducedMotion) {
        leaf.x += wind.x * pace;
        leaf.y += wind.y * pace;
      }
      if (leaf.x < view.x - 12 || leaf.x > view.right + 12 || leaf.y < view.y - 12 || leaf.y > view.bottom + 12) {
        // Back in on the side the wind comes from, some of it past him, where he is looking.
        const across = (Math.random() - 0.5) * (i % 3 === 0 ? 60 : Math.max(view.width, view.height));
        const back = Math.max(view.width, view.height) * 0.5;
        const from = i % 3 === 0 ? farmer : { x: view.centerX, y: view.centerY };
        leaf.x = Math.max(view.x - 10, Math.min(view.right + 10, from.x - wind.x * back - wind.y * across));
        leaf.y = Math.max(view.y - 10, Math.min(view.bottom + 10, from.y - wind.y * back + wind.x * across));
      }
      leaf.image.setPosition(Math.round(leaf.x), Math.round(leaf.y + Math.sin(leaf.spin) * 3)).setRotation(Math.round(leaf.spin) * (Math.PI / 2));
    });
  }

  /** Lets go of everything it drew. `keepOne` stays standing: the one the arrow is going to. */
  end(): void {
    for (const { sprite, shadow } of this.drawn) {
      sprite.destroy();
      shadow.destroy();
    }
    for (const print of this.prints) print.destroy();
    for (const { image } of this.leaves) image.destroy();
    this.over.destroy();
    this.under.destroy();
  }
}

/** Feet on the ground, by kind: split hooves, or a rabbit's long hind pair. A dropping now and then. */
function printTexture(scene: Phaser.Scene, species: QuarrySpecies, sign: boolean): string {
  const key = `hunt-print:${species}:${sign}`;
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, 9, 9);
  if (!texture) return key;
  const ctx = texture.getContext();
  const dot = (colour: string, ...cells: [number, number, number, number][]) => {
    ctx.fillStyle = colour;
    for (const [x, y, w, h] of cells) ctx.fillRect(x, y, w, h);
  };
  if (sign) {
    dot("#2b1d33", [2, 4, 2, 2], [5, 3, 2, 2], [4, 6, 2, 2]);
    dot("#6a4a3a", [2, 4, 1, 1], [5, 3, 1, 1], [4, 6, 1, 1]);
  } else if (species === "rabbit") dot("#33233a", [1, 2, 4, 2], [1, 6, 4, 2], [7, 4, 2, 1]);
  else if (species === "deer") dot("#33233a", [2, 2, 4, 2], [6, 3, 1, 1], [2, 5, 4, 2], [6, 5, 1, 1]);
  else dot("#33233a", [2, 2, 4, 2], [2, 5, 4, 2], [0, 1, 1, 2], [0, 6, 1, 2]);
  texture.refresh();
  texture.setFilter(0);
  return key;
}

function leafTexture(scene: Phaser.Scene): string {
  const key = "hunt-leaf";
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, 5, 4);
  if (!texture) return key;
  const ctx = texture.getContext();
  ctx.fillStyle = "#a85f35";
  ctx.fillRect(0, 1, 5, 2);
  ctx.fillRect(1, 0, 3, 4);
  ctx.fillStyle = "#e9a24d";
  ctx.fillRect(1, 1, 3, 1);
  texture.refresh();
  texture.setFilter(0);
  return key;
}
