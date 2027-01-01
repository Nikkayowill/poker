import { describe, expect, it } from "vitest";
import type Phaser from "phaser4";
import { cullScenery } from "@/components/arcade/stackacres-td/city-view";

function scenery(at: { x: number; y: number }, realWidth: number, realHeight: number) {
  const image = {
    x: at.x,
    y: at.y,
    scaleX: 1,
    scaleY: 1,
    originX: 0,
    originY: 0,
    frame: { realWidth, realHeight },
    get displayWidth() {
      return Math.abs(this.scaleX * this.frame.realWidth);
    },
    get displayHeight() {
      return Math.abs(this.scaleY * this.frame.realHeight);
    },
    willRender: ((): boolean => true) as (camera?: unknown) => boolean,
  };
  cullScenery(image as unknown as Phaser.GameObjects.Image);
  const camera = (x: number, y: number) => ({ worldView: { x, y, right: x + 100, bottom: y + 100 } }) as unknown as Phaser.Cameras.Scene2D.Camera;
  return { image, drawn: (x: number, y: number) => image.willRender.call(image, camera(x, y) as never) };
}

describe("skipping scenery that is off screen", () => {
  it("draws what overlaps the view and skips what does not", () => {
    const { drawn } = scenery({ x: 200, y: 50 }, 20, 20);
    expect(drawn(150, 0)).toBe(true);
    expect(drawn(0, 0)).toBe(false);
    expect(drawn(221, 0)).toBe(false);
    expect(drawn(220, 0)).toBe(true);
  });

  it("goes by the new size after the image is scaled or given another frame", () => {
    const { image, drawn } = scenery({ x: 200, y: 50 }, 20, 20);
    expect(drawn(230, 0)).toBe(false);
    image.scaleX = 2;
    expect(drawn(230, 0)).toBe(true);
    image.scaleX = 1;
    expect(drawn(230, 0)).toBe(false);
    image.frame = { realWidth: 40, realHeight: 20 };
    expect(drawn(230, 0)).toBe(true);
  });

  it("goes by where the image is drawn, not where it is anchored", () => {
    // A tree crown 64 tall anchored near its foot: the foot is 10px below the view, the crown reaches up into it.
    const { image, drawn } = scenery({ x: 50, y: 110 }, 64, 64);
    expect(drawn(0, 0)).toBe(false);
    image.originX = 0.5;
    image.originY = 0.9375;
    expect(drawn(0, 0)).toBe(true);
    // And one anchored at its foot that really is off the top of the view stays skipped.
    image.y = -10;
    expect(drawn(0, 0)).toBe(false);
  });

  it("still defers to the image's own answer when it is in view", () => {
    const image = { x: 0, y: 0, scaleX: 1, scaleY: 1, originX: 0, originY: 0, frame: { realWidth: 10, realHeight: 10 }, displayWidth: 10, displayHeight: 10, willRender: ((): boolean => false) as (camera?: unknown) => boolean };
    cullScenery(image as unknown as Phaser.GameObjects.Image);
    expect(image.willRender.call(image, { worldView: { x: 0, y: 0, right: 50, bottom: 50 } } as never)).toBe(false);
  });
});
