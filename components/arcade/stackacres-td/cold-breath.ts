import type Phaser from "phaser4";

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

const EVERY_MS = 2600;
const LIFE_MS = 950;
const RISE = 7;
const DRIFT = 5;
const ALPHA = 0.8;
/** How far above the farmer's feet the mouth is. */
const MOUTH_UP = 6;
/** More than this many at once is a crowd nobody is counting. */
const MAX_PUFFS = 10;

interface Puff {
  image: Phaser.GameObjects.Rectangle;
  born: number;
  x: number;
  y: number;
  /** Which way it drifts: the way the farmer was facing when it was breathed. */
  side: number;
}

/** Somebody whose breath might show: where they stand and which way they face, -1 left, 1 right, 0 towards or away.
 *  `key` tells one from another between frames. */
export interface Breather {
  key: string;
  x: number;
  y: number;
  side: number;
}

/** Breath showing on a day cold enough for frost: a small white puff from each person every few seconds, which rises
 *  and thins away. Each breathes in their own time. A handful of rectangles at most; nothing with reduced motion. */
export class ColdBreath {
  private puffs: Puff[] = [];
  private nextAt = new Map<string, number>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
  ) {}

  /** On entering an area: what was drawn went with the last one. */
  reset(): void {
    this.puffs = [];
    this.nextAt.clear();
  }

  /** `people` are whoever is near enough to be seen breathing, the farmer among them. */
  update(time: number, cold: boolean, people: readonly Breather[]): void {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const puff = this.puffs[i];
      const age = (time - puff.born) / LIFE_MS;
      if (age >= 1) {
        puff.image.destroy();
        this.puffs.splice(i, 1);
        continue;
      }
      puff.image
        .setPosition(Math.round(puff.x + puff.side * DRIFT * age), Math.round(puff.y - RISE * age))
        .setAlpha(ALPHA * (1 - age))
        // It spreads as it goes.
        .setSize(age < 0.4 ? 2 : 3, 2);
    }
    if (!cold) return;
    for (const { key, x, y, side } of people) {
      const due = this.nextAt.get(key);
      if (due === undefined) {
        // Somebody new: their first breath comes at any point in the cycle, so a crowd does not puff as one.
        this.nextAt.set(key, time + Math.random() * EVERY_MS);
        continue;
      }
      if (time < due || this.puffs.length >= MAX_PUFFS) continue;
      this.nextAt.set(key, time + EVERY_MS * (0.85 + Math.random() * 0.3));
      const px = x + side * 6;
      const py = y - MOUTH_UP;
      const image = this.keep(this.scene.add.rectangle(px, py, 2, 2, 0xf4f8ff).setDepth(y + 1).setAlpha(ALPHA));
      this.puffs.push({ image, born: time, x: px, y: py, side });
    }
  }
}
