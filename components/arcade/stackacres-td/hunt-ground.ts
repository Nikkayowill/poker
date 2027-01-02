import type Phaser from "phaser4";
import { mulberry32 } from "@/lib/seeded-random";
import { footClear, findPath, lineClear, type Grid, type Point } from "@/lib/stackacres-td/movement";
import {
  LOOK_AT,
  PICKED_OUT,
  SHOT_REACH,
  inSight,
  newBand,
  stalkScore,
  stepBand,
  tracksAlong,
  type Band,
  type BandAnimal,
  type BandSurroundings,
  type Sense,
  type Track,
} from "@/lib/stackacres/hunt-band";
import type { HuntingWeapon, QuarrySpecies } from "@/lib/stackacres/hunting";
import { SPRITES } from "@/lib/stackacres/hunt-sprites";
import { SHADOW_SMOOTHNESS, sortAt } from "./depth";
import { newHeading, turned, type Heading } from "@/lib/stackacres/quarry-view";
import { QUARRY_MAP, quarryFrame, quarryKind, type QuarryLook } from "./quarry-frames";

/**
 * The stalk on the map: lib/stackacres/hunt-band.ts moves the animals, this draws
 * them among the trees, with their tracks and the wind.
 *
 * Everything he needs to know is in the world, and nothing is written or drawn
 * over it: a head comes up, one snorts, leaves go by on the wind. Nothing here
 * decides a rule.
 */

/** A thing he would hear. */
export type StalkSound = "looked" | "fled" | "charge";

export interface HuntGroundOptions {
  readonly seed: number;
  readonly species: QuarrySpecies;
  readonly weapon?: HuntingWeapon;
  readonly raining: boolean;
  readonly onSound: (sound: StalkSound) => void;
  /** They are running, and this is what gave him away. */
  readonly onFled?: (by: Sense) => void;
  /** They have gone for good. */
  readonly onLost: (charged: boolean) => void;
  /** Something has come into reach of what he carries, or gone out of it. */
  readonly onReach: (inReach: boolean) => void;
}

export const BINOCULAR_REACH = 320;

const OVER = 9_990;
const LEAVES = 9;
/** Long enough to be a walk through the woods, short enough to be one go. In map px, along the path. */
const TRAIL = { short: 340, long: 720 };

interface Drawn {
  readonly animal: BandAnimal;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Ellipse;
  /** 0 while the woods hide it, 1 once he can make it out. */
  shown: number;
  covered: number;
  /** How long it has not moved, in ms. */
  stood: number;
  readonly heading: Heading;
  wasX: number;
  wasY: number;
}

/** How far along its stride one drawn tail on or head on has all its feet down, in map px. */
const STOOD = 5;

export class HuntGround {
  readonly band: Band;
  private readonly drawn: Drawn[];
  private prints: Phaser.GameObjects.Image[] = [];
  private readonly leaves: { image: Phaser.GameObjects.Image; x: number; y: number; spin: number }[] = [];
  private charged = false;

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
    this.layPrints();
    this.drawn = band.animals.map((animal) => {
      const look: QuarryLook = animal.young ? "young" : animal.antlers ? "antlers" : "plain";
      const sprite = keep(scene.add.sprite(animal.x, animal.y, QUARRY_MAP, `${quarryKind(animal.species, look)}/graze0`).setOrigin(0.5, 1));
      const width = SPRITES[quarryKind(animal.species, look)].w * 0.18;
      const shadow = keep(scene.add.ellipse(animal.x, animal.y, width, width * 0.28, 0x140c1c, 0.3).setSmoothness(SHADOW_SMOOTHNESS));
      sprite.setAlpha(0);
      shadow.setAlpha(0);
      return { animal, sprite, shadow, shown: 0, covered: 0, stood: 0, heading: newHeading(), wasX: animal.x, wasY: animal.y };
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
    const band = newBand({ seed: options.seed, species: options.species, spots: second ? [first.at, second.at] : [first.at], tracks, now: scene.time.now, open }, random);
    return new HuntGround(scene, grid, keep, options, band, second ? tracksAlong([first.at, ...second.path], random, false) : []);
  }

  static inHabitat(
    scene: Phaser.Scene,
    grid: Grid,
    keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
    { sign, feed, refuge }: { sign: Point; feed: Point; refuge: Point },
    options: HuntGroundOptions,
  ): HuntGround | null {
    const open = (x: number, y: number) => footClear(grid, { x, y });
    const path = findPath(grid, sign, feed);
    if (!path.length || !open(feed.x, feed.y) || !open(refuge.x, refuge.y)) return null;
    const random = mulberry32(options.seed);
    const tracks = tracksAlong([sign, ...path], random, options.raining);
    const onward = tracksAlong([feed, ...findPath(grid, feed, refuge)], random, false);
    const band = newBand({ seed: options.seed, species: options.species, spots: [feed, refuge], tracks, now: scene.time.now, open }, mulberry32(options.seed));
    return new HuntGround(scene, grid, keep, options, band, onward);
  }

  private hidden = (from: Point, to: Point): boolean => !lineClear(this.grid, from, to);

  update(time: number, delta: number, farmer: Point, speed: number, hour: number, reducedMotion: boolean, wind = true, binoculars = false): void {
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
        this.options.onSound("charge");
        if (!reducedMotion) this.scene.cameras.main.shake(260, 0.006);
      } else if (event === "fled") {
        this.options.onSound("fled");
        if (this.band.gaveAway) this.options.onFled?.(this.band.gaveAway);
        // Running feet mark the ground deep: every one of these can be read at once.
        this.band.tracks = this.onward;
        this.band.read = this.onward.length;
        this.layPrints();
      } else if (event === "looked") this.options.onSound("looked");
      else if (event === "gone") {
        this.options.onLost(this.charged);
        return;
      }
    }
    const reached = this.inSight(farmer) !== null;
    if (reached !== this.reached) {
      this.reached = reached;
      this.options.onReach(reached);
    }
    this.drawAnimals(time, delta, farmer, binoculars);
    this.drawTrail();
    if (wind) this.drawWind(delta, farmer, reducedMotion);
    else for (const { image } of this.leaves) image.setVisible(false);
  }

  /** How far off the closest of them is. */
  nearest(farmer: Point): number {
    return Math.min(...this.band.animals.map((a) => Math.hypot(a.x - farmer.x, a.y - farmer.y)));
  }

  private reached = false;

  /** How well he has done if he drew on this one now. */
  score(animal: BandAnimal, farmer: Point): number {
    return stalkScore(this.band, animal, farmer);
  }

  /** The one he would raise the rifle on from here, if he can see any. */
  inSight(farmer: Point, weapon = this.options.weapon): BandAnimal | null {
    if (!weapon) return null;
    // At rifle range an animal can still be invisible in the woods.
    return inSight(this.band, farmer, (a, b) => this.drawn[a.id].shown <= 0.5 || this.hidden(a, b), weapon);
  }

  /** The animal under a finger, if he can make it out and has a line to it. */
  hit(at: Point, farmer: Point, weapon = this.options.weapon): BandAnimal | null {
    if (!weapon || this.band.phase !== "feeding") return null;
    // Overlapping finger-sized hit areas should pick the animal touched,
    // independent of its position in the herd.
    let best: BandAnimal | null = null;
    let closest = 22;
    for (const { animal, shown } of this.drawn) {
      const d = Math.hypot(at.x - animal.x, at.y - (animal.y - 12));
      if (shown <= 0.5 || d >= closest) continue;
      if (Math.hypot(animal.x - farmer.x, animal.y - farmer.y) > SHOT_REACH[weapon] || this.hidden(animal, farmer)) continue;
      closest = d;
      best = animal;
    }
    return best;
  }

  canSee(animal: BandAnimal, farmer: Point, reach: number): boolean {
    return animal.act !== "gone" && Math.hypot(animal.x - farmer.x, animal.y - farmer.y) <= reach && !this.hidden(animal, farmer);
  }

  spot(at: Point, farmer: Point): BandAnimal | null {
    let nearest = 22;
    let found: BandAnimal | null = null;
    for (const { animal, shown } of this.drawn) {
      const distance = Math.hypot(at.x - animal.x, at.y - (animal.y - 12));
      if (shown <= 0.5 || distance >= nearest || !this.canSee(animal, farmer, BINOCULAR_REACH)) continue;
      nearest = distance;
      found = animal;
    }
    return found;
  }

  private drawAnimals(time: number, delta: number, farmer: Point, binoculars: boolean): void {
    for (const d of this.drawn) {
      const { animal: a, sprite } = d;
      const moved = Math.hypot(a.x - d.wasX, a.y - d.wasY);
      d.covered += Math.min(moved, 20);
      d.stood = moved > 0.05 ? 0 : d.stood + delta;
      const view = turned(d.heading, a.x - d.wasX, a.y - d.wasY, delta);
      d.wasX = a.x;
      d.wasY = a.y;
      const gone = a.act === "gone";
      sprite.setVisible(!gone);
      d.shadow.setVisible(!gone);
      if (gone) continue;
      // It comes out of the trees as he nears it. One he has made out, or one running, stays plain a good way further.
      const reach = binoculars ? BINOCULAR_REACH : PICKED_OUT + (d.shown > 0.5 || a.act === "run" ? 70 : 0);
      const nearby = Math.hypot(a.x - farmer.x, a.y - farmer.y) < reach;
      const visible = (!binoculars && (this.options.weapon || a.act === "run")) || !this.hidden(farmer, a);
      const want = nearby && visible ? 1 : 0;
      d.shown = Math.max(0, Math.min(1, d.shown + (want ? delta : -delta) / 420));
      sprite.setAlpha(d.shown);
      d.shadow.setAlpha(0.3 * d.shown);
      if (d.shown === 0) continue;
      // One waiting for the others on the way stands facing the way it was going, not hung in mid leap or turned
      // across them: only side on is there a drawing of it with its head up, so tail on it is one of the walking ones.
      const waiting = a.act === "run" && d.stood > 90;
      const anim = waiting ? (view === "side" ? "alert" : "walk") : a.act === "run" ? "run" : a.act === "walk" ? "walk" : a.act === "look" ? (a.alarm > LOOK_AT ? "alert" : "look") : "graze";
      const look: QuarryLook = a.young ? "young" : a.antlers ? "antlers" : "plain";
      sprite.setFrame(quarryFrame(quarryKind(a.species, look), anim, time + a.id * 170, waiting ? STOOD : d.covered, view));
      sprite.setFlipX(a.facing < 0);
      const x = Math.round(a.x);
      const y = Math.round(a.y);
      sortAt(sprite.setPosition(x, y + 1), a.y);
      // Head on it covers less ground.
      d.shadow.setScale(view !== "side" && (anim === "walk" || anim === "run") ? 0.55 : 1, 1);
      sortAt(d.shadow.setPosition(x, y), a.y - 1);
    }
  }

  private drawTrail(): void {
    const { read } = this.band;
    this.prints.forEach((print, i) => {
      if (i >= read) return;
      // The freshest ones show a little darker, so the way on can be picked out.
      const want = i > read - 7 ? 0.75 : 0.42;
      print.setAlpha(print.alpha + (want - print.alpha) * 0.12);
    });
  }

  /** Leaves going over on the wind, the same wind that carries his scent. */
  private drawWind(delta: number, farmer: Point, reducedMotion: boolean): void {
    const view = this.scene.cameras.main.worldView;
    const { wind } = this.band;
    const pace = (22 + 46 * wind.force) * (Math.min(delta, 100) / 1_000);
    this.leaves.forEach((leaf, i) => {
      if (reducedMotion) {
        // A still, tapered trail of leaves shows where scent travels.
        leaf.image.setVisible(i < 3).setAlpha(0.95 - 0.24 * Math.min(i, 3))
          .setPosition(farmer.x + wind.x * (15 + 6 * i), farmer.y - 9 + wind.y * (15 + 6 * i))
          .setRotation(Math.atan2(wind.y, wind.x));
        return;
      }
      leaf.image.setVisible(true).setAlpha(0.85);
      leaf.spin += delta * 0.004;
      leaf.x += wind.x * pace;
      leaf.y += wind.y * pace;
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

  /** Lets go of everything it drew. */
  end(): void {
    for (const { sprite, shadow } of this.drawn) {
      sprite.destroy();
      shadow.destroy();
    }
    for (const print of this.prints) print.destroy();
    for (const { image } of this.leaves) image.destroy();
  }
}

/** How each kind marks the ground. */
const PRINTS: Readonly<Record<QuarrySpecies, "hoof" | "cloven" | "paw" | "pad" | "bird" | "pair">> = {
  rabbit: "pair", squirrel: "pair", turkey: "bird", pheasant: "bird", raccoon: "pad", fox: "paw", coyote: "paw",
  deer: "hoof", boar: "cloven", elk: "hoof", bear: "pad",
};

/** Feet on the ground: split hooves, paws, a bird's three toes, or a long hind pair. A dropping now and then. */
function printTexture(scene: Phaser.Scene, species: QuarrySpecies, sign: boolean): string {
  const key = `hunt-print:${PRINTS[species]}:${sign}`;
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, 9, 9);
  if (!texture) return key;
  const ctx = texture.getContext();
  const dot = (colour: string, ...cells: [number, number, number, number][]) => {
    ctx.fillStyle = colour;
    for (const [x, y, w, h] of cells) ctx.fillRect(x, y, w, h);
  };
  const shape: Record<(typeof PRINTS)[QuarrySpecies], [number, number, number, number][]> = {
    hoof: [[2, 2, 4, 2], [6, 3, 1, 1], [2, 5, 4, 2], [6, 5, 1, 1]],
    cloven: [[2, 2, 4, 2], [2, 5, 4, 2], [0, 1, 1, 2], [0, 6, 1, 2]],
    paw: [[2, 3, 3, 3], [6, 2, 1, 2], [6, 5, 1, 2]],
    pad: [[1, 2, 4, 5], [6, 2, 2, 1], [6, 4, 2, 1], [6, 6, 2, 1]],
    bird: [[2, 4, 3, 1], [5, 4, 3, 1], [5, 2, 2, 1], [5, 6, 2, 1]],
    pair: [[1, 2, 4, 2], [1, 6, 4, 2], [7, 4, 2, 1]],
  };
  if (sign) {
    dot("#2b1d33", [2, 4, 2, 2], [5, 3, 2, 2], [4, 6, 2, 2]);
    dot("#6a4a3a", [2, 4, 1, 1], [5, 3, 1, 1], [4, 6, 1, 1]);
  } else dot("#33233a", ...shape[PRINTS[species]]);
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
