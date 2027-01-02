import type Phaser from "phaser4";
import type { Coat } from "@/lib/stackacres/bloodlines";
import type { StackAcresLivestock } from "@/lib/stackacres/catalogue";
import {
  clearWalk,
  dogSkill,
  HERD_KINDS,
  largestBunch,
  newHerdAnimal,
  newHerdDog,
  shapeAt,
  stepHerd,
  type HerdAnimal,
  type HerdCue,
  type HerdDog,
  type HerdSurroundings,
  type RoundUp,
} from "@/lib/stackacres/herd-mind";
import { fourWay, type FourWay } from "@/lib/stackacres/body-room";
import { bubbleArt, bubbleFor } from "./animal-cues";
import { gapBetween, type Body } from "@/lib/stackacres-td/elbow-room";
import { petCanWalk, petFits, petReach } from "@/lib/stackacres-td/pet-ground";
import { SHADOW_SMOOTHNESS, sortAt } from "./depth";

export interface Roam {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AreaAnimal {
  breed: string;
  roam: Roam;
  start?: { x: number; y: number };
  water?: boolean;
}

interface BreedMeta {
  w: number;
  h: number;
  foot: number;
  idle: number;
  walk: number;
  eat: number;
  /** Frames of it lying down, side on only. None for a breed that never does. */
  rest?: number;
}

type Dir = FourWay;
type State = "idle" | "eat" | "walk";
const DIRS: readonly Dir[] = ["right", "up", "left", "down"];

export const LIVESTOCK_TEXTURE = "livestock";

const PACE: Record<string, { speed: number; shy: number }> = {
  cow: { speed: 11, shy: 0 },
  cow_caramel: { speed: 11, shy: 0 },
  steer: { speed: 11, shy: 0 },
  donkey: { speed: 12, shy: 0 },
  sheep: { speed: 14, shy: 22 },
  sheep_yellow: { speed: 14, shy: 22 },
  goat: { speed: 18, shy: 0 },
  pig: { speed: 13, shy: 0 },
  hog: { speed: 13, shy: 0 },
  piglet: { speed: 16, shy: 20 },
  hen: { speed: 18, shy: 22 },
  hen_white: { speed: 18, shy: 22 },
  rooster: { speed: 18, shy: 22 },
  duck: { speed: 10, shy: 28 },
  rabbit: { speed: 30, shy: 40 },
  dog: { speed: 34, shy: 0 },
  cat: { speed: 23, shy: 0 },
};
const DEFAULT_PACE = { speed: 14, shy: 0 };
const SPACING = 14;
/** The dog's practice, kept in this browser only: it moves no Gold and decides nothing the server does. */
const DOG_PRACTICE_KEY = "stackacres.dog-roundups";

function dogRoundUps(): number {
  try {
    return Number(window.localStorage.getItem(DOG_PRACTICE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function rememberDogRoundUp(): void {
  try {
    window.localStorage.setItem(DOG_PRACTICE_KEY, String(dogRoundUps() + 1));
  } catch {
    // Storage can be refused; the dog just stays as good as it was.
  }
}

/** How near the farmer an animal's name shows. */
const NAME_REACH = 40;
const SPACING_PER_WIDTH = 0.45;

/** How much lower each breed's back is lying down, in map px, for the bubble over it. */
const LEGS: Readonly<Record<string, number>> = { cow: 8, cow_caramel: 8, steer: 7, sheep: 4, sheep_yellow: 4, pig: 4, hog: 4, hen: 3, hen_white: 3 };
/** Where the feet end in a side-on frame and one facing him, for the breeds whose cell is taller than that pose. The rest end at
 *  `BreedMeta.foot`. Without it, one of these floats off its shadow and drops as it turns to face him. */
const SIDE_FOOT: Readonly<Record<string, number>> = { cow: 37, sheep: 26, sheep_yellow: 26, hog: 27, pig: 25 };
const FRONT_FOOT: Readonly<Record<string, number>> = { sheep: 29, sheep_yellow: 29, hog: 29, pig: 29 };
/** Ground shadow, by breed: width and depth in map px. */
const SHADOWS: Readonly<Record<string, readonly [number, number]>> = {
  cow: [32, 8], cow_caramel: [32, 8], steer: [34, 8], sheep: [20, 6], sheep_yellow: [20, 6], pig: [20, 6], hog: [20, 6], hen: [10, 4], hen_white: [10, 4], dog: [16, 5], cat: [12, 4],
};
/** Bubbles are UI: above the daylight tint, like people's emotes. */
const BUBBLE_DEPTH = 10_001;
const BUBBLE_MS = 1900;
/** A fleece ready to come off is that much more sheep. */
const FULL_FLEECE = 1.12;
/** A new one stands this much of its full size, and grows from there. */
const NEWBORN = 0.55;
/** Coats are laid over the breed's own drawing, so a cow keeps her patches. */
const COAT_TINT: Readonly<Record<Coat, number>> = { plain: 0xffffff, russet: 0xe39a6b, slate: 0xa7a4bd, honey: 0xffd873 };
const HOP_MS = 320;
/** How long it is on its knees, getting down or up. */
const KNEEL_MS = 170;
/** Further than this from its new square, in map px, an animal is put there instead of walking. */
const WALK_HOME_REACH = 96;

/** One of the player's own animals: its mind, and what draws it. */
interface Resident {
  mind: HerdAnimal;
  breed: string;
  meta: BreedMeta;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  dir: Dir;
  anim: "idle" | "walk" | "eat" | "rest";
  lying: boolean;
  /** When it last lay down or got up. */
  kneltAt: number;
  /** Its size beside a grown one of its breed. */
  size: number;
  /** When its last hop began, or 0. */
  hopAt: number;
  bubble: { image: Phaser.GameObjects.Image; born: number } | null;
  name: string;
}

/** What the farm knows about an animal that changes how it behaves. */
export interface ResidentFacts {
  hungry: boolean;
  ready: boolean;
  tended: boolean;
  trust: number;
  /** How much of its full size it has reached, 0 to 1. */
  grown: number;
  /** Who it keeps by while it grows up. */
  mother: string | null;
  coat: Coat;
  name: string;
}

/** What is going on around the herd this frame, from the scene. */
interface LivestockAround {
  farmer: { x: number; y: number };
  farmerSpeed: number;
  hour: number;
  raining: boolean;
  /** The animal he is walking over to. */
  heldId: string | null;
  /** Everyone else on foot. The pets stop for them, and for him. */
  people?: readonly { x: number; y: number }[];
}

interface Animal {
  breed: string;
  meta: BreedMeta;
  sprite: Phaser.GameObjects.Sprite;
  /** None for one on the water. */
  shadow: Phaser.GameObjects.Ellipse | null;
  roam: Roam;
  water: boolean;
  x: number;
  y: number;
  dir: Dir;
  state: State;
  until: number;
  target: { x: number; y: number } | null;
  speed: number;
}

type OpenAt = (x: number, y: number, water: boolean) => boolean;

export class Livestock {
  private animals = new Map<string, Animal>();
  private residents = new Map<string, Resident>();
  /** The residents' minds, in one list for the herd to look round at. Rebuilt when somebody comes or goes. */
  private herd: HerdAnimal[] = [];
  private roundUp: RoundUp | null = null;
  /** Everyone stands on the square they were set on: the player is moving them by hand. */
  private standing = false;
  /** The ground as of the last frame. */
  private open: OpenAt | null = null;
  /** prefers-reduced-motion, as of the last frame. */
  private still = false;
  private breeds: Record<string, BreedMeta> | null = null;
  /** A small arrow over everyone being moved, so one behind a tree is not lost. Only while there is a round-up on. */
  private marks: Phaser.GameObjects.Graphics | null = null;
  /** One name, over whichever of the player's animals the farmer is beside. */
  private nameTag: Phaser.GameObjects.Text | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
  ) {}

  private ensureAnims(): Record<string, BreedMeta> {
    if (this.breeds) return this.breeds;
    const texture = this.scene.textures.get(LIVESTOCK_TEXTURE);
    const breeds = (texture.customData as { breeds?: Record<string, BreedMeta> }).breeds ?? {};
    for (const [breed, meta] of Object.entries(breeds)) {
      for (const anim of ["idle", "walk", "eat"] as const) {
        if (meta[anim] === 0) continue;
        for (const dir of DIRS) {
          const key = animKey(breed, anim, dir);
          if (this.scene.anims.exists(key)) continue;
          const frames = Array.from({ length: meta[anim] }, (_, i) => ({ key: LIVESTOCK_TEXTURE, frame: `${breed}_${anim}_${dir}_${i}` }));
          this.scene.anims.create({ key, frames, frameRate: anim === "walk" ? 8 : anim === "eat" ? 5 : 4, repeat: -1 });
        }
      }
      for (const dir of ["left", "right"] as const) {
        const key = animKey(breed, "rest", dir);
        if (!meta.rest || this.scene.anims.exists(key)) continue;
        const frames = Array.from({ length: meta.rest }, (_, i) => ({ key: LIVESTOCK_TEXTURE, frame: `${breed}_rest_${dir}_${i}` }));
        this.scene.anims.create({ key, frames, frameRate: 2, repeat: -1 });
      }
    }
    this.breeds = breeds;
    return breeds;
  }

  clear(): void {
    this.animals.clear();
    this.residents.clear();
    this.herd = [];
    this.roundUp = null;
    // Both were kept by the scene, which has just destroyed them with the rest of the area.
    this.marks = null;
    this.nameTag = null;
  }

  spawnArea(list: readonly AreaAnimal[], open: OpenAt): void {
    for (const [key, animal] of this.animals) {
      if (!key.startsWith("area:")) continue;
      animal.sprite.destroy();
      animal.shadow?.destroy();
      this.animals.delete(key);
    }
    if (list.length === 0) return;
    const breeds = this.ensureAnims();
    list.forEach((spec, i) => {
      const meta = breeds[spec.breed];
      if (!meta) return;
      const water = spec.water === true;
      const start = spec.start;
      const spot = start && petFits(start, meta.w, water, open)
        ? start
        : this.pickSpot(spec.roam, water, open, null, 40, meta.w);
      if (!spot) return;
      const sprite = this.keep(this.scene.add.sprite(spot.x, spot.y, LIVESTOCK_TEXTURE, `${spec.breed}_idle_down_0`));
      this.add(`area:${i}`, spec.breed, meta, sprite, spec.roam, water);
    });
  }

  makeSprite(breed: string, at: { x: number; y: number }): Phaser.GameObjects.Sprite | null {
    const meta = this.ensureAnims()[breed];
    if (!meta) return null;
    const sprite = this.scene.add.sprite(at.x, at.y, LIVESTOCK_TEXTURE, `${breed}_idle_down_0`);
    sprite.setOrigin(0.5, meta.foot / meta.h).setDepth(at.y);
    return sprite;
  }

  /** Gives one of the player's animals its mind, living inside `roam`. Replaces whoever was under that id. */
  own(id: string, kind: StackAcresLivestock, breed: string, sprite: Phaser.GameObjects.Sprite, roam: Roam): void {
    const meta = this.ensureAnims()[breed];
    if (!meta) return;
    this.drop(id);
    const shadow = this.groundShadow(breed, sprite);
    const mind = newHerdAnimal({ id, kind, at: { x: sprite.x, y: sprite.y }, roam });
    // Everyone starts part way through something, facing their own way, so a pen never moves in step.
    const turn = Math.random() * Math.PI * 2;
    mind.facing = { x: Math.cos(turn), y: Math.sin(turn) };
    mind.until = this.scene.time.now + Math.random() * 3500;
    mind.greetAfter = this.scene.time.now + 1500;
    const resident: Resident = { mind, breed, meta, sprite, shadow, dir: fourWay(mind.facing.x, mind.facing.y, null), anim: "idle", lying: false, kneltAt: Number.NEGATIVE_INFINITY, size: 1, hopAt: 0, bubble: null, name: "" };
    this.residents.set(id, resident);
    this.herd = [...this.residents.values()].map((r) => r.mind);
    sprite.play({ key: animKey(breed, "idle", resident.dir), repeat: -1 }, true);
    sprite.anims.setProgress(Math.random());
  }

  /** What the farm says of an animal now. Cheap, and pushed on every unit draw. */
  tell(id: string, facts: ResidentFacts): void {
    const resident = this.residents.get(id);
    if (!resident) return;
    const { mind } = resident;
    const size = facts.grown >= 1 ? 1 : NEWBORN + (0.85 - NEWBORN) * facts.grown;
    if (size !== resident.size) mind.shape = shapeAt(mind.kind, size);
    resident.size = size;
    mind.motherId = facts.mother;
    const [w, h] = SHADOWS[resident.breed] ?? [16, 5];
    resident.shadow.setSize(w * resident.size, h * resident.size);
    if (facts.coat === "plain") resident.sprite.clearTint();
    else resident.sprite.setTint(COAT_TINT[facts.coat]);
    // A meal or a visit answers the bubble it was showing.
    if ((mind.hungry && !facts.hungry) || (!mind.tended && facts.tended)) mind.cueAfter = 0;
    const { hungry, ready, tended, trust } = facts;
    Object.assign(mind, { hungry, ready, tended, trust });
    resident.name = facts.name;
  }

  private drawName(farmer: { x: number; y: number }, heldId: string | null): void {
    const resident = this.residents.get(heldId ?? this.nearest(farmer, NAME_REACH) ?? "");
    if (!resident?.name || resident.bubble || !resident.sprite.visible) {
      this.nameTag?.setVisible(false);
      return;
    }
    this.nameTag ??= this.keep(
      this.scene.add
        .text(0, 0, "", { fontFamily: "system-ui, sans-serif", fontSize: "7px", fontStyle: "bold", color: "#fff6dc", stroke: "#2a1a2e", strokeThickness: 2, resolution: 6 })
        .setOrigin(0.5, 1)
        .setDepth(BUBBLE_DEPTH),
    );
    const { mind, meta, size } = resident;
    if (this.nameTag.text !== resident.name) this.nameTag.setText(resident.name);
    this.nameTag.setPosition(Math.round(mind.x), Math.round(mind.y - (meta.w >= 48 ? 30 : 19) * size)).setVisible(true);
  }

  /** Its square moved under it (a round-up settling): it walks over rather than blinking across. */
  rehome(id: string, at: { x: number; y: number }, roam: Roam): boolean {
    const mind = this.residents.get(id)?.mind;
    if (!mind) return false;
    mind.home = { x: at.x, y: at.y };
    mind.roam = roam;
    // A fence in the way would stop it outside its pen for good, so that one is put home instead.
    const open = this.open;
    const blocked = open !== null && !clearWalk(mind, at, (x, y) => open(x, y, false));
    if (this.still || blocked || Math.hypot(mind.x - at.x, mind.y - at.y) > WALK_HOME_REACH) this.fadeIn(id, at);
    else {
      mind.act = "amble";
      mind.target = { x: at.x, y: at.y };
    }
    return true;
  }

  /** Too far to walk back, or motion is turned down: it is simply there, coming up out of nothing rather than blinking. */
  private fadeIn(id: string, at: { x: number; y: number }): void {
    const resident = this.residents.get(id);
    if (!resident) return;
    Object.assign(resident.mind, { x: at.x, y: at.y, vx: 0, vy: 0, act: "stand", target: null, until: this.scene.time.now + 800 });
    if (this.still) return;
    this.scene.tweens.add({ targets: [resident.sprite, resident.shadow], alpha: { from: 0, to: 1 }, duration: 420 });
  }

  keepOwned(ids: ReadonlySet<string>): void {
    for (const id of [...this.residents.keys()]) if (!ids.has(id)) this.drop(id);
  }

  private drop(id: string): void {
    const resident = this.residents.get(id);
    if (!resident) return;
    resident.shadow.destroy();
    resident.bubble?.image.destroy();
    this.residents.delete(id);
    this.herd = this.herd.filter((mind) => mind.id !== id);
  }

  /** Stands everyone on the square they belong to while the player moves them by hand, so a tap lifts what it lands on. */
  setStanding(on: boolean): void {
    if (this.standing === on) return;
    this.standing = on;
    if (!on) return;
    for (const { mind } of this.residents.values()) {
      mind.x = mind.home.x;
      mind.y = mind.home.y;
      mind.vx = 0;
      mind.vy = 0;
      mind.act = "stand";
      mind.target = null;
      mind.until = 0;
    }
  }

  /** A happy hop: fed, looked after or given something up. */
  hop(id: string): boolean {
    const resident = this.residents.get(id);
    if (!resident) return false;
    resident.hopAt = this.scene.time.now;
    return true;
  }

  say(id: string, cue: HerdCue): void {
    const resident = this.residents.get(id);
    if (resident) this.showBubble(resident, cue);
  }

  /** The farm's own animals that would look up at a call: awake and fed, nearest to it first. */
  within(at: { x: number; y: number }): string[] {
    return [...this.residents]
      .filter(([, { mind }]) => !mind.hungry && mind.act !== "sleep")
      .sort(([, a], [, b]) => Math.hypot(a.mind.x - at.x, a.mind.y - at.y) - Math.hypot(b.mind.x - at.x, b.mind.y - at.y))
      .map(([id]) => id);
  }

  /** The nearest of the player's animals to a point, inside `reach`. */
  nearest(at: { x: number; y: number }, reach: number): string | null {
    let best: string | null = null;
    let closest = reach;
    for (const mind of this.herd) {
      const d = Math.hypot(mind.x - at.x, mind.y - 4 - at.y);
      if (d <= closest) {
        closest = d;
        best = mind.id;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- rounding up

  /** Starts moving `ids`. The dogs on the map go to work. */
  startRoundUp(ids: readonly string[]): number {
    const moving = new Set(ids.filter((id) => this.residents.has(id)));
    if (moving.size === 0) return 0;
    const dogs: HerdDog[] = [];
    for (const [key, animal] of this.animals) {
      if (animal.breed === "dog") dogs.push(newHerdDog(key, animal));
    }
    this.marks ??= this.keep(this.scene.add.graphics().setDepth(BUBBLE_DEPTH - 1));
    this.roundUp = { bell: null, bellUntil: 0, ids: moving, dogs, skill: dogSkill(dogRoundUps()) };
    return moving.size;
  }

  ringBell(at: { x: number; y: number }, ms: number): void {
    if (!this.roundUp) return;
    this.roundUp.bell = { x: at.x, y: at.y };
    this.roundUp.bellUntil = this.scene.time.now + ms;
  }

  /** Where the animals being moved are standing. */
  roundedUp(): { id: string; x: number; y: number }[] {
    const up = this.roundUp;
    return up ? this.herd.filter((mind) => up.ids.has(mind.id)).map(({ id, x, y }) => ({ id, x, y })) : [];
  }

  /** The round-up is over. Anyone not settled walks back to the square they came from. */
  endRoundUp(settled: ReadonlySet<string> = new Set()): void {
    const up = this.roundUp;
    this.roundUp = null;
    this.marks?.destroy();
    this.marks = null;
    if (!up) return;
    if (settled.size > 0 && up.dogs.length > 0) rememberDogRoundUp();
    for (const dog of up.dogs) {
      const animal = this.animals.get(dog.id);
      if (animal) this.setState(animal, "idle", this.scene.time.now + 1500, animal.dir);
    }
    for (const mind of this.herd) {
      if (!up.ids.has(mind.id)) continue;
      if (!settled.has(mind.id)) {
        this.rehome(mind.id, mind.home, mind.roam);
        continue;
      }
      this.say(mind.id, "settled");
      // Its new square arrives with the farm's next draw, and it walks there then.
      mind.act = "stand";
      mind.target = null;
      mind.vx = 0;
      mind.vy = 0;
      mind.until = this.scene.time.now + 2500;
    }
  }

  /** How many of the ones being moved are in one bunch, for the bar to count. */
  bunched(): { together: number; total: number } {
    const up = this.roundUp;
    return up ? largestBunch(this.herd, up.ids) : { together: 0, total: 0 };
  }

  get roundingUp(): boolean {
    return this.roundUp !== null;
  }

  update(time: number, delta: number, around: LivestockAround, open: OpenAt, reducedMotion: boolean): void {
    const { farmer } = around;
    const dt = Math.min(delta, 100) / 1000;
    this.still = reducedMotion;
    this.open = open;
    this.updateResidents(time, delta, around, open, reducedMotion);
    const dogs = this.roundUp?.dogs;
    for (const [key, a] of this.animals) {
      if (!a.sprite.active) {
        this.animals.delete(key);
        continue;
      }
      const working = dogs?.find((dog) => dog.id === key);
      if (working) {
        this.drawDogAtWork(a, working, time);
        continue;
      }
      if (reducedMotion) {
        if (a.sprite.anims.isPlaying) a.sprite.anims.stop();
        const still = `${a.breed}_idle_${a.dir}_0`;
        if (a.sprite.frame.name !== still) a.sprite.setFrame(still);
        continue;
      }
      const dx = farmer.x - a.x;
      const dy = farmer.y - a.y;
      const near = Math.hypot(dx, dy);
      const shy = (PACE[a.breed] ?? DEFAULT_PACE).shy;
      if (shy > 0 && near < shy && a.state !== "walk") {
        const away = { x: a.x - (dx / (near || 1)) * 32, y: a.y - (dy / (near || 1)) * 32 };
        const spot = this.clampSpot(a, away, open);
        if (spot) {
          a.target = spot;
          a.speed = (PACE[a.breed] ?? DEFAULT_PACE).speed * 2;
          this.setState(a, "walk", Number.POSITIVE_INFINITY, faceOf(spot.x - a.x, spot.y - a.y));
        }
      }
      if (a.state === "walk" && a.target) {
        const tx = a.target.x - a.x;
        const ty = a.target.y - a.y;
        const left = Math.hypot(tx, ty);
        const step = a.speed * dt;
        if (left <= step) {
          a.x = a.target.x;
          a.y = a.target.y;
          a.target = null;
          this.setState(a, "idle", time + 1200 + Math.random() * 3000, a.dir);
        } else {
          const nx = a.x + (tx / left) * step;
          const ny = a.y + (ty / left) * step;
          if (petCanWalk(a, a.target, a.meta.w, a.water, open) && !this.someoneAhead(a, nx, ny, around)) {
            a.x = nx;
            a.y = ny;
          } else {
            a.target = null;
            this.setState(a, "idle", time + 800, a.dir);
          }
        }
        this.place(a);
        continue;
      }
      if (time < a.until) continue;
      const roll = Math.random();
      if (roll < 0.4 && a.meta.eat > 0) {
        this.setState(a, "eat", time + 2500 + Math.random() * 4500, a.dir);
      } else if (roll < 0.85) {
        const spot = this.pickSpot(a.roam, a.water, open, a, 56, a.meta.w);
        if (spot) {
          a.target = spot;
          a.speed = (PACE[a.breed] ?? DEFAULT_PACE).speed * (0.85 + Math.random() * 0.3);
          this.setState(a, "walk", Number.POSITIVE_INFINITY, faceOf(spot.x - a.x, spot.y - a.y));
        } else {
          this.setState(a, "idle", time + 1500, a.dir);
        }
      } else {
        this.setState(a, "idle", time + 2000 + Math.random() * 4000, DIRS[Math.floor(Math.random() * 4)]);
      }
    }
  }

  /** Steps the player's animals and draws what they are up to. */
  private updateResidents(time: number, delta: number, around: LivestockAround, open: OpenAt, reducedMotion: boolean): void {
    if (this.residents.size === 0) return;
    // A round-up is something he is doing, not decoration, so it moves them whatever the motion setting.
    if ((!reducedMotion || this.roundUp) && !this.standing) {
      const scene: HerdSurroundings = {
        now: time,
        hour: around.hour,
        raining: around.raining,
        farmer: around.farmer,
        farmerSpeed: around.farmerSpeed,
        heldId: around.heldId,
        open: (x, y) => open(x, y, false),
        roundUp: this.roundUp,
      };
      for (const { id, cue } of stepHerd(this.herd, scene, delta)) this.say(id, cue);
    }
    for (const [id, resident] of this.residents) {
      if (!resident.sprite.active) {
        this.drop(id);
        continue;
      }
      this.drawResident(resident, time, reducedMotion);
    }
    if (this.marks) this.drawMarks(this.marks);
    this.drawName(around.farmer, around.heldId);
  }

  private drawMarks(marks: Phaser.GameObjects.Graphics): void {
    marks.clear();
    for (const { mind, meta, bubble } of this.residents.values()) {
      if (bubble || !this.roundUp?.ids.has(mind.id)) continue;
      const x = Math.round(mind.x);
      const y = Math.round(mind.y) - (meta.w >= 48 ? 36 : 25);
      marks.fillStyle(0x2a1a2e).fillRect(x - 4, y - 1, 9, 3).fillRect(x - 3, y + 2, 7, 1).fillRect(x - 2, y + 3, 5, 1).fillRect(x - 1, y + 4, 3, 1);
      marks.fillStyle(0xf6e7b0).fillRect(x - 3, y, 7, 1).fillRect(x - 2, y + 1, 5, 1).fillRect(x - 1, y + 2, 3, 1).fillRect(x, y + 3, 1, 1);
    }
  }

  private drawResident(r: Resident, time: number, reducedMotion: boolean): void {
    const { mind, sprite, meta } = r;
    const speed = Math.hypot(mind.vx, mind.vy);
    const lying = !reducedMotion && (mind.act === "rest" || mind.act === "sleep") && (meta.rest ?? 0) > 0;
    let dir = fourWay(mind.facing.x, mind.facing.y, r.dir);
    // It only lies side on. One that was coming or going lies whichever way is its own.
    if (lying && (dir === "up" || dir === "down")) dir = r.lying ? r.dir : mind.id.charCodeAt(0) % 2 ? "left" : "right";
    const anim = lying ? "rest" : speed > 1 ? "walk" : mind.act === "graze" && meta.eat > 0 ? "eat" : "idle";
    if (lying !== r.lying) {
      r.lying = lying;
      r.kneltAt = time;
    }
    const kneeling = !reducedMotion && speed <= 1 && time - r.kneltAt < KNEEL_MS;
    if (kneeling && (dir === "up" || dir === "down")) dir = r.dir;
    if (reducedMotion || kneeling) {
      if (sprite.anims.isPlaying) sprite.anims.stop();
      const still = kneeling && (dir === "left" || dir === "right") ? `${r.breed}_kneel_${dir}_0` : `${r.breed}_idle_${dir}_0`;
      if (sprite.frame.name !== still) sprite.setFrame(still);
    } else if (anim !== r.anim || dir !== r.dir || !sprite.anims.isPlaying) {
      sprite.play({ key: animKey(r.breed, anim, dir), repeat: -1 }, true);
    }
    r.anim = anim;
    r.dir = dir;
    if (!reducedMotion) {
      // Its feet keep up with the ground: an amble is the sheet's own pace, a run is quicker.
      sprite.anims.timeScale = anim === "walk" ? Math.max(0.7, Math.min(2.8, speed / HERD_KINDS[mind.kind].amble)) : 1;
    }

    // Lying and kneeling frames are drawn standing on the breed's own foot line.
    const foot = lying || kneeling ? meta.foot : dir === "left" || dir === "right" ? SIDE_FOOT[r.breed] ?? meta.foot : dir === "down" ? FRONT_FOOT[r.breed] ?? meta.foot : meta.foot;
    const lower = lying ? LEGS[r.breed] ?? 0 : 0;

    let lift = 0;
    let sx = 1;
    let sy = 1;
    const hop = time - r.hopAt;
    if (r.hopAt > 0 && hop < HOP_MS) {
      const t = hop / HOP_MS;
      lift = reducedMotion ? 0 : Math.sin(Math.PI * t) * 5;
      sy = 1 + (reducedMotion ? 0 : Math.sin(Math.PI * 2 * t) * 0.1);
      sx = 2 - sy;
    } else if (speed > HERD_KINDS[mind.kind].run * 0.6 && mind.kind !== "cattle" && mind.kind !== "steer") {
      // Sheep, hogs and hens bounce at a run. Cattle put their heads down and go.
      lift = Math.abs(Math.sin(time / 75 + mind.home.x)) * 2.5;
    } else if (lying) {
      sy = 1 + Math.sin(time / 900 + mind.home.x) * 0.018;
    }
    const bulk = (mind.kind === "pig" && mind.ready ? FULL_FLEECE : 1) * r.size;
    sprite.setScale(sx * bulk, sy * bulk);

    const x = Math.round(mind.x);
    const y = Math.round(mind.y);
    sortAt(sprite.setPosition(x, y + Math.round((meta.foot - foot) * r.size) - Math.round(lift)), mind.y);
    r.shadow.setPosition(x, y - 1).setVisible(sprite.visible);

    if (r.bubble) {
      const age = time - r.bubble.born;
      if (age >= BUBBLE_MS) {
        r.bubble.image.destroy();
        r.bubble = null;
      } else {
        const rise = reducedMotion ? 0 : age < 60 ? 2 : age < 120 ? 1 : 0;
        const head = meta.w >= 48 ? 34 : meta.w >= 32 ? 24 : 17;
        r.bubble.image.setPosition(x - 5, y + lower - Math.round(head * r.size) - 12 + rise).setAlpha(age > BUBBLE_MS - 180 ? 0.5 : 1);
      }
    }
  }

  private showBubble(r: Resident, cue: HerdCue): void {
    r.bubble?.image.destroy();
    const art = bubbleArt(this.scene, bubbleFor(cue, r.mind.kind));
    const image = this.keep(this.scene.add.image(r.mind.x, r.mind.y - 30, art.key, art.frame).setOrigin(0, 0).setDepth(BUBBLE_DEPTH));
    r.bubble = { image, born: this.scene.time.now };
  }

  /** A dog on a round-up: herd-mind moves it, this runs its legs. */
  private drawDogAtWork(a: Animal, dog: HerdDog, time: number): void {
    a.x = dog.x;
    a.y = dog.y;
    a.target = null;
    const speed = Math.hypot(dog.vx, dog.vy);
    if (speed > 4) this.setState(a, "walk", time, fourWay(dog.facing.x, dog.facing.y, a.dir));
    else this.setState(a, "idle", time, a.dir);
    a.sprite.anims.timeScale = speed > 4 ? Math.max(1, Math.min(2.4, speed / 38)) : 1;
    this.place(a);
  }

  private add(key: string, breed: string, meta: BreedMeta, sprite: Phaser.GameObjects.Sprite, roam: Roam, water: boolean): void {
    sprite.setOrigin(0.5, meta.foot / meta.h).setDepth(sprite.y);
    const dir = DIRS[Math.floor(Math.random() * 4)];
    const shadow = water ? null : this.groundShadow(breed, sprite);
    const animal: Animal = {
      breed, meta, sprite, shadow, roam, water, dir,
      x: sprite.x, y: sprite.y, state: "idle", until: 0, target: null, speed: 0,
    };
    this.animals.set(key, animal);
    this.place(animal);
    this.setState(animal, "idle", this.scene.time.now + Math.random() * 4000, dir);
    sprite.anims.setProgress(Math.random());
  }

  private groundShadow(breed: string, at: { x: number; y: number }): Phaser.GameObjects.Ellipse {
    const [w, h] = SHADOWS[breed] ?? [16, 5];
    return this.keep(this.scene.add.ellipse(at.x, at.y - 1, w, h, 0x140c1c, 0.26).setDepth(-1).setSmoothness(SHADOW_SMOOTHNESS));
  }

  /** Draws one of the pets, and its shadow, where it stands. */
  private place(a: Animal): void {
    const x = Math.round(a.x);
    const y = Math.round(a.y);
    sortAt(a.sprite.setPosition(x, y), a.y);
    a.shadow?.setPosition(x, y - 1);
  }

  private setState(a: Animal, state: State, until: number, dir: Dir): void {
    a.until = until;
    if (a.state === state && a.dir === dir && a.sprite.anims.isPlaying) return;
    a.state = state;
    a.dir = dir;
    a.sprite.play({ key: animKey(a.breed, state, dir), repeat: -1 }, true);
    a.sprite.anims.timeScale = 1;
  }

  private pickSpot(roam: Roam, water: boolean, open: OpenAt, from: Animal | null, reach: number, width: number): { x: number; y: number } | null {
    for (let tries = 0; tries < 10; tries++) {
      let x: number;
      let y: number;
      if (from) {
        const angle = Math.random() * Math.PI * 2;
        const d = 12 + Math.random() * reach;
        x = from.x + Math.cos(angle) * d;
        y = from.y + Math.sin(angle) * d;
      } else {
        x = roam.x + 8 + Math.random() * Math.max(1, roam.w - 16);
        y = roam.y + 8 + Math.random() * Math.max(1, roam.h - 16);
      }
      if (x < roam.x + 4 || y < roam.y + 4 || x > roam.x + roam.w - 4 || y > roam.y + roam.h - 4) continue;
      if (!petFits({ x, y }, width, water, open)) continue;
      if (this.crowded(x, y, from, width)) continue;
      if (from && !petCanWalk(from, { x, y }, width, water, open)) continue;
      return { x, y };
    }
    return null;
  }

  private clampSpot(a: Animal, want: { x: number; y: number }, open: OpenAt): { x: number; y: number } | null {
    const x = Math.max(a.roam.x + 4, Math.min(a.roam.x + a.roam.w - 4, want.x));
    const y = Math.max(a.roam.y + 4, Math.min(a.roam.y + a.roam.h - 4, want.y));
    if (Math.hypot(x - a.x, y - a.y) < 6) return null;
    return petCanWalk(a, { x, y }, a.meta.w, a.water, open) ? { x, y } : null;
  }

  /** The pets on the ground, as things to walk round. */
  petBodies(): Body[] {
    return [...this.animals.values()].filter((a) => !a.water).map(petBody);
  }

  private someoneAhead(a: Animal, x: number, y: number, { farmer, people = [] }: LivestockAround): boolean {
    const now = petBody(a);
    const next = { ...now, x, y };
    return [farmer, ...people].some((p) => gapBetween(p, next, next) < 1 && gapBetween(p, next, next) < gapBetween(p, now, now));
  }

  private crowded(x: number, y: number, self: Animal | null, width: number): boolean {
    for (const other of this.animals.values()) {
      if (other === self) continue;
      const ox = other.target?.x ?? other.x;
      const oy = other.target?.y ?? other.y;
      const room = Math.max(SPACING, (width + other.meta.w) * SPACING_PER_WIDTH);
      if (Math.abs(ox - x) < room && Math.abs(oy - y) < room * 0.5) return true;
    }
    return false;
  }
}

function petBody(a: Animal): Body {
  return { x: a.x, y: a.y, rx: petReach(a.meta.w) + 4, ry: 8 };
}

function animKey(breed: string, anim: string, dir: Dir): string {
  return `lv:${breed}:${anim}:${dir}`;
}

function faceOf(dx: number, dy: number): Dir {
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
}

/** Which livestock breed draws one of the player's animals. Hens, sheep and cattle vary by id so a flock isn't all one colour. */
/** Which drawing an animal wears. A coat is laid over the white one of its kind, where its color reads true. */
export function breedForStock(stock: string, id: string, coat: Coat = "plain"): string | null {
  const odd = id.charCodeAt(id.length - 1) % 2 === 1;
  if (coat !== "plain" && stock === "hen") return "hen_white";
  if (coat !== "plain" && stock === "pig") return "sheep";
  switch (stock) {
    case "hen":
      return odd ? "hen_white" : "hen";
    case "cattle":
      return odd ? "cow_caramel" : "cow";
    case "steer":
      return "steer";
    // Stored as a pig, sold, named and shorn as a sheep (lib/stackacres/catalogue.ts). So it is drawn as one.
    case "pig":
      return odd ? "sheep_yellow" : "sheep";
    case "hog":
      return "hog";
    default:
      return null;
  }
}
