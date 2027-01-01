import type Phaser from "phaser4";

/** Map coordinates. Phaser updates worldView at render time, after the scene's update. */
export type CityView = Pick<Phaser.Geom.Rectangle, "x" | "y" | "right" | "bottom">;

export function inView(view: CityView, x: number, y: number, width: number, height: number): boolean {
  return x <= view.right && y <= view.bottom && x + width >= view.x && y + height >= view.y;
}

export function cityResolution(dpr: number, zoom: number, maxZoom: number) {
  const scaled = Math.max(1, Math.min(zoom, maxZoom, Math.floor((zoom * 2) / dpr)));
  return { dpr: Math.min(2, (dpr * scaled) / zoom), zoom: scaled };
}

/** Skips drawing `image` while it is off screen. Asked for every piece of scenery on every frame, so the drawn size
 *  is worked out once and again only when the frame or the scale changes; Phaser's own getters redo it each call. */
export function cullScenery(image: Phaser.GameObjects.Image): void {
  const willRender = image.willRender;
  let frame = image.frame;
  let scaleX = image.scaleX;
  let scaleY = image.scaleY;
  let width = image.displayWidth;
  let height = image.displayHeight;
  image.willRender = function (camera) {
    if (image.frame !== frame || image.scaleX !== scaleX || image.scaleY !== scaleY) {
      frame = image.frame;
      scaleX = image.scaleX;
      scaleY = image.scaleY;
      width = image.displayWidth;
      height = image.displayHeight;
    }
    // From the image's own corner: a swaying crown is anchored at its trunk, not its top left, and by `x`,`y` alone
    // it was skipped while its trunk was below the screen and the crown above it was in view.
    const left = image.x - image.originX * width;
    const top = image.y - image.originY * height;
    return inView(camera.worldView, left, top, width, height) && willRender.call(image, camera);
  };
}

/** Steps down once after sustained misses, never back up during a visit, so the size cannot oscillate. */
export class CityFrameBudget {
  private frames = 0;
  private slow = 0;

  shouldReduce(ms: number): boolean {
    if (ms > 20) this.slow++;
    if (++this.frames < 60) return false;
    const reduce = this.slow >= 12;
    this.reset();
    return reduce;
  }

  reset(): void {
    this.frames = this.slow = 0;
  }
}
