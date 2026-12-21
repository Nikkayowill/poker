import type Phaser from "phaser";

/** Map coordinates. Phaser updates worldView at render time, after the scene's update. */
export type CityView = Pick<Phaser.Geom.Rectangle, "x" | "y" | "right" | "bottom">;

export function inView(view: CityView, x: number, y: number, width: number, height: number): boolean {
  return x <= view.right && y <= view.bottom && x + width >= view.x && y + height >= view.y;
}

/** Keep the same field of view and integer zoom while limiting touch screens to 2x. */
export function cityResolution(dpr: number, zoom: number, maxZoom: number) {
  const scaled = Math.max(1, Math.min(zoom, maxZoom, Math.floor((zoom * 2) / dpr)));
  return { dpr: Math.min(2, (dpr * scaled) / zoom), zoom: scaled };
}

/** Only for upright, top-left anchored scenery. Keep logical visibility for taps, fades and collision. */
export function cullScenery(image: Phaser.GameObjects.Image): void {
  const willRender = image.willRender;
  image.willRender = function (camera) {
    return inView(camera.worldView, image.x, image.y, image.displayWidth, image.displayHeight)
      && willRender.call(image, camera);
  };
}

/** One step down only after sustained misses, ignoring a lone stall or a tab resume.
 * Never oscillate between sizes during a visit. At 1x each art pixel still gets a pixel. */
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
