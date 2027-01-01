import type Phaser from "phaser4";
import { describe, expect, it } from "vitest";
import { WindSway, standWhere } from "@/components/arcade/stackacres-td/wind-sway";

/** As much of a Phaser image as placing one needs: 40 by 60 px, origin in fractions of it. */
function fakeImage(x = 0, y = 0) {
  const image = {
    x, y, originX: 0, originY: 0, scaleX: 1, scaleY: 1, rotation: 0,
    get displayWidth() { return 40 * image.scaleX; },
    get displayHeight() { return 60 * image.scaleY; },
    get displayOriginX() { return 40 * image.originX; },
    get displayOriginY() { return 60 * image.originY; },
    setOrigin(ox: number, oy: number) { image.originX = ox; image.originY = oy; return image; },
    setScale(sx: number, sy: number) { image.scaleX = sx; image.scaleY = sy; return image; },
    setPosition(px: number, py: number) { image.x = px; image.y = py; return image; },
  };
  return image as unknown as Phaser.GameObjects.Image;
}

const corner = (image: Phaser.GameObjects.Image) => ({
  left: image.x - image.displayOriginX * image.scaleX,
  top: image.y - image.displayOriginY * image.scaleY,
});

describe("a light laid over a swaying treetop", () => {
  it("is drawn on the treetop, not beside it", () => {
    const wind = new WindSway();
    const treetop = fakeImage(100, 200);
    // The tree stands on (120, 270), and sways about that.
    wind.add(treetop, 120, 270, 1, true);
    expect(corner(treetop)).toEqual({ left: 100, top: 200 });
    const light = standWhere(fakeImage(), treetop);
    wind.add(light, 120, 270, 1, true);
    expect(corner(light)).toEqual({ left: 100, top: 200 });
  });

  it("leans with it", () => {
    const wind = new WindSway();
    const treetop = fakeImage(100, 200);
    wind.add(treetop, 120, 270, 2, false);
    const light = standWhere(fakeImage(), treetop);
    wind.add(light, 120, 270, 2, false);
    const view = { x: 0, y: 0, right: 400, bottom: 400 } as Phaser.Geom.Rectangle;
    for (const at of [300, 900, 1700, 2600]) {
      wind.update(at, { x: 0, y: 0 }, false, false, view);
      expect(light.rotation).toBe(treetop.rotation);
    }
  });
});
