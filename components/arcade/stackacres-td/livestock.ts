import type Phaser from "phaser";
import { sortAt } from "./depth";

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
}

type Dir = "right" | "up" | "left" | "down";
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
const SPACING_PER_WIDTH = 0.45;
const STAND_FOR_FARMER = 30;

interface Animal {
  breed: string;
  meta: BreedMeta;
  sprite: Phaser.GameObjects.Sprite;
  roam: Roam;
  water: boolean;
  x: number;
  y: number;
  dir: Dir;
  state: State;
  until: number;
  target: { x: number; y: number } | null;
  speed: number;
  owned: boolean;
}

export type OpenAt = (x: number, y: number, water: boolean) => boolean;

export class Livestock {
  private animals = new Map<string, Animal>();
  private breeds: Record<string, BreedMeta> | null = null;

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
    }
    this.breeds = breeds;
    return breeds;
  }

  clear(): void {
    this.animals.clear();
  }

  spawnArea(list: readonly AreaAnimal[], open: OpenAt): void {
    for (const [key, animal] of this.animals) {
      if (!key.startsWith("area:")) continue;
      animal.sprite.destroy();
      this.animals.delete(key);
    }
    if (list.length === 0) return;
    const breeds = this.ensureAnims();
    list.forEach((spec, i) => {
      const meta = breeds[spec.breed];
      if (!meta) return;
      const water = spec.water === true;
      const start = spec.start;
      const spot = start && open(start.x, start.y, water)
        ? start
        : this.pickSpot(spec.roam, water, open, null, 40, meta.w);
      if (!spot) return;
      const sprite = this.keep(this.scene.add.sprite(spot.x, spot.y, LIVESTOCK_TEXTURE, `${spec.breed}_idle_down_0`));
      this.add(`area:${i}`, spec.breed, meta, sprite, spec.roam, water, false);
    });
  }

  makeSprite(breed: string, at: { x: number; y: number }): Phaser.GameObjects.Sprite | null {
    const meta = this.ensureAnims()[breed];
    if (!meta) return null;
    const sprite = this.scene.add.sprite(at.x, at.y, LIVESTOCK_TEXTURE, `${breed}_idle_down_0`);
    sprite.setOrigin(0.5, meta.foot / meta.h).setDepth(at.y);
    return sprite;
  }

  own(id: string, breed: string, sprite: Phaser.GameObjects.Sprite, roam: Roam): void {
    const meta = this.ensureAnims()[breed];
    if (!meta) return;
    this.add(`unit:${id}`, breed, meta, sprite, roam, false, true);
  }

  keepOwned(ids: ReadonlySet<string>): void {
    for (const key of [...this.animals.keys()]) {
      if (key.startsWith("unit:") && !ids.has(key.slice(5))) this.animals.delete(key);
    }
  }

  update(time: number, delta: number, farmer: { x: number; y: number }, open: OpenAt, reducedMotion: boolean): void {
    const dt = Math.min(delta, 100) / 1000;
    for (const [key, a] of this.animals) {
      if (!a.sprite.active) {
        this.animals.delete(key);
        continue;
      }
      if (reducedMotion) {
        if (a.sprite.anims.isPlaying) a.sprite.anims.stop();
        a.sprite.setFrame(`${a.breed}_idle_${a.dir}_0`);
        continue;
      }
      const dx = farmer.x - a.x;
      const dy = farmer.y - a.y;
      const near = Math.hypot(dx, dy);
      if (a.owned && near < STAND_FOR_FARMER) {
        this.setState(a, "idle", time + 1500, faceOf(dx, dy));
        continue;
      }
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
          if (open(nx, ny, a.water)) {
            a.x = nx;
            a.y = ny;
          } else {
            a.target = null;
            this.setState(a, "idle", time + 800, a.dir);
          }
        }
        sortAt(a.sprite.setPosition(Math.round(a.x), Math.round(a.y)), a.y);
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

  private add(key: string, breed: string, meta: BreedMeta, sprite: Phaser.GameObjects.Sprite, roam: Roam, water: boolean, owned: boolean): void {
    sprite.setOrigin(0.5, meta.foot / meta.h).setDepth(sprite.y);
    const dir = DIRS[Math.floor(Math.random() * 4)];
    const animal: Animal = {
      breed, meta, sprite, roam, water, owned, dir,
      x: sprite.x, y: sprite.y, state: "idle", until: 0, target: null, speed: 0,
    };
    this.animals.set(key, animal);
    this.setState(animal, "idle", this.scene.time.now + Math.random() * 4000, dir);
    sprite.anims.setProgress(Math.random());
  }

  private setState(a: Animal, state: State, until: number, dir: Dir): void {
    a.until = until;
    if (a.state === state && a.dir === dir && a.sprite.anims.isPlaying) return;
    a.state = state;
    a.dir = dir;
    a.sprite.play({ key: animKey(a.breed, state, dir), repeat: -1 }, true);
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
      if (!open(x, y, water)) continue;
      if (this.crowded(x, y, from, width)) continue;
      if (from && !clearLine(from, { x, y }, water, open)) continue;
      return { x, y };
    }
    return null;
  }

  private clampSpot(a: Animal, want: { x: number; y: number }, open: OpenAt): { x: number; y: number } | null {
    const x = Math.max(a.roam.x + 4, Math.min(a.roam.x + a.roam.w - 4, want.x));
    const y = Math.max(a.roam.y + 4, Math.min(a.roam.y + a.roam.h - 4, want.y));
    if (Math.hypot(x - a.x, y - a.y) < 6) return null;
    return open(x, y, a.water) && clearLine(a, { x, y }, a.water, open) ? { x, y } : null;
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

function animKey(breed: string, anim: string, dir: Dir): string {
  return `lv:${breed}:${anim}:${dir}`;
}

function faceOf(dx: number, dy: number): Dir {
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
}

function clearLine(from: { x: number; y: number }, to: { x: number; y: number }, water: boolean, open: OpenAt): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!open(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, water)) return false;
  }
  return true;
}

export function breedForStock(stock: string, id: string): string | null {
  const odd = id.charCodeAt(id.length - 1) % 2 === 1;
  switch (stock) {
    case "hen":
      return odd ? "hen_white" : "hen";
    case "cattle":
      return odd ? "cow_caramel" : "cow";
    case "steer":
      return "steer";
    case "pig":
      return "pig";
    case "hog":
      return "hog";
    default:
      return null;
  }
}
