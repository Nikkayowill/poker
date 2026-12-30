import type Phaser from "phaser";

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

const EVERY_MS = 2600;
const LIFE_MS = 950;
const RISE = 7;
const DRIFT = 5;
const ALPHA = 0.8;
/** How far above the farmer's feet the mouth is. */
const MOUTH_UP = 6;

interface Puff {
  image: Phaser.GameObjects.Rectangle;
  born: number;
  x: number;
  y: number;
  /** Which way it drifts: the way the farmer was facing when it was breathed. */
  side: number;
}

/** The farmer's breath showing on a day cold enough for frost: a small white puff every few seconds that rises and
 *  thins away. One or two rectangles at most; nothing with reduced motion. */
export class ColdBreath {
  private puffs: Puff[] = [];
  private nextAt = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
  ) {}

  /** On entering an area: what was drawn went with the last one. */
  reset(): void {
    this.puffs = [];
    this.nextAt = 0;
  }

  /** `feet` is where the farmer stands and `side` which way they face: -1 left, 1 right, 0 towards or away. */
  update(time: number, cold: boolean, feet: { x: number; y: number }, side: number): void {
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
    if (!cold || time < this.nextAt) return;
    this.nextAt = time + EVERY_MS * (0.85 + Math.random() * 0.3);
    const x = feet.x + side * 6;
    const y = feet.y - MOUTH_UP;
    const image = this.keep(this.scene.add.rectangle(x, y, 2, 2, 0xf4f8ff).setDepth(feet.y + 1).setAlpha(ALPHA));
    this.puffs.push({ image, born: time, x, y, side });
  }
}
