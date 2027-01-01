import type Phaser from "phaser4";
import { SHADOW_SMOOTHNESS, sortAt } from "./depth";
import {
  CHUNK_STAGGER_MS,
  CHUNK_WAIT_MS,
  MAGNET_DELAY_MS,
  chunkAt,
  flyToward,
  inMagnetReach,
  type ChunkKind,
  type Flight,
  type Point,
} from "@/lib/stackacres-td/chunks";
import { CHUNK_ART } from "@/lib/stackacres-td/gather-nodes";

interface Chunk {
  kind: ChunkKind;
  image: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  from: Point;
  rest: Point;
  popAt: number;
  flight: Flight | null;
}

export class ChunkDrops {
  private chunks: Chunk[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: <T extends Phaser.GameObjects.GameObject>(object: T) => T,
    private readonly farmer: () => { feet: Point; middle: Point; depth: number },
    private readonly onCollect: (kind: ChunkKind, last: boolean) => void,
  ) {}

  drop(kind: ChunkKind, from: Point, rests: readonly Point[], now: number): void {
    const texture = CHUNK_ART[kind].texture;
    rests.forEach((rest, index) => {
      const shadow = this.keep(this.scene.add.ellipse(from.x, from.y, 7, 2, 0x140c1c, 0.25).setDepth(-1).setSmoothness(SHADOW_SMOOTHNESS));
      const image = this.keep(this.scene.add.image(from.x, from.y, texture).setOrigin(0.5, 1).setDepth(from.y).setVisible(false));
      if (index % 2 === 1) image.setFlipX(true);
      shadow.setVisible(false);
      this.chunks.push({ kind, image, shadow, from, rest, popAt: now + index * CHUNK_STAGGER_MS, flight: null });
    });
  }

  update(now: number, delta: number): void {
    if (this.chunks.length === 0) return;
    const { feet, middle, depth } = this.farmer();
    const landed: Chunk[] = [];
    for (const chunk of this.chunks) {
      const age = now - chunk.popAt;
      if (age < 0) continue;
      chunk.image.setVisible(true);
      chunk.shadow.setVisible(chunk.flight === null);
      if (chunk.flight) {
        const next = flyToward(chunk.flight, middle, delta);
        chunk.flight = next;
        sortAt(chunk.image.setPosition(next.at.x, next.at.y + chunk.image.height / 2), depth + 0.5);
        if (next.arrived) landed.push(chunk);
        continue;
      }
      const { ground, lift } = chunkAt(chunk.from, chunk.rest, age);
      sortAt(chunk.image.setPosition(ground.x, ground.y - lift), ground.y);
      chunk.shadow.setPosition(ground.x, ground.y).setScale(1 - Math.min(0.5, lift / 18));
      if (age >= MAGNET_DELAY_MS && (inMagnetReach(ground, feet) || age >= CHUNK_WAIT_MS)) {
        chunk.flight = { at: { x: ground.x, y: ground.y - chunk.image.height / 2 }, speed: 0 };
      }
    }
    for (const chunk of landed) {
      chunk.image.destroy();
      chunk.shadow.destroy();
      this.chunks.splice(this.chunks.indexOf(chunk), 1);
      this.onCollect(chunk.kind, this.chunks.length === 0);
    }
  }

  clear(): void {
    for (const chunk of this.chunks) {
      chunk.image.destroy();
      chunk.shadow.destroy();
    }
    this.chunks = [];
  }

}
