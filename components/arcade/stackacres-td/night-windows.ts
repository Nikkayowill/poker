import type Phaser from "phaser";
import { findPanes, groundCovered, paneShowing, paneStrips, type Cover, type MarkedPane, type PaneRect } from "@/lib/stackacres-td/window-glass";
import { awakeAt, bedtimeAt, lightsAt, litLevel } from "@/lib/stackacres-td/daylight";
import { inView, type CityView } from "./city-view";
import type { PropSpec } from "./scene-settings";

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

const POOL_TEXTURE = "light-pool";
const POOL_W = 64;
const POOL_H = 40;
const POOL_STEPS = 6;
const POOL_TINT = 0xff8c2e;
const WINDOW_POOL_ALPHA = 0.28;
const LAMP_POOL_ALPHA = 0.26;
/** Only windows this near the ground throw light on it. */
const SPILL_REACH = 44;

/** Windows the finder passes over, marked by hand in their picture's own pixels. Olive's house is slate glass in a
 *  slate wall: its four upstairs panes and the long window on the side. The chapel's rose window is in panes too
 *  small to pass for one. */
const MARKED_WINDOWS: Readonly<Record<string, readonly MarkedPane[]>> = {
  "district-home-olive": [
    { x: 62, y: 138, w: 20, h: 12, slate: true },
    { x: 84, y: 138, w: 20, h: 12, slate: true },
    { x: 142, y: 138, w: 20, h: 12, slate: true },
    { x: 164, y: 138, w: 20, h: 12, slate: true },
    { x: 153, y: 178, w: 50, h: 7, slate: true },
  ],
  "district-chapel": [{ x: 36, y: 83, w: 8, h: 6 }],
};

/** Glass-coloured things drawn into a building's picture that are not its windows, and so are never lit: the fire
 *  engine parked in the station's bay, windscreen and all, and the steel plaque on its front step. */
const NOT_WINDOWS: Readonly<Record<string, readonly PaneRect[]>> = {
  "district-firestation": [
    { x: 104, y: 152, w: 56, h: 74 },
    { x: 24, y: 198, w: 48, h: 32 },
  ],
};

interface Lit {
  image: Phaser.GameObjects.Image;
  /** In map units. */
  pane: PaneRect;
  /** The building it is set in. Whoever stands below its feet is in front of it. */
  building: PropSpec;
  /** The lamps level at which this room's light comes on. */
  wake: number;
  /** When whoever lives behind it turns in and gets up. `null` keeps the light on all night. */
  sleeps: Sleeps;
}

type Sleeps = { bed: number; rise: number } | null;

interface Pool {
  image: Phaser.GameObjects.Image;
  alpha: number;
  /** As for a window. `null` is a light that simply follows the lamps, as the ones indoors do. */
  wake: number | null;
  sleeps: Sleeps;
}

/** Houses light up through the evening, a room at a time; the first well before dark. */
const HOUSE_LIGHTS = { early: 0.12, late: 0.5, roomApart: 0.1 };

/**
 * The light a town gives off after dark: the glass of each window glowing in its own shape, and soft pools of it on
 * the ground under windows and lamps. The panes are drawn over the night tint, so they keep their warm colour, and are
 * cut away where somebody walks in front.
 */
export class NightWindows {
  private lit: Lit[] = [];
  private pools: Pool[] = [];
  private alphaOf: (building: PropSpec) => number = () => 1;
  /** Whether a building's rooms go dark when its people go to bed, as a town's houses do. */
  private sleepy: (building: PropSpec) => boolean = () => false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
    private readonly depth: number,
  ) {}

  /** Lights the windows of every building that has a window light on it. Returns the lights it took care of.
   *  `alphaOf` says how solid a building is drawn just now, so its windows fade with it. */
  build<L extends { kind: string; x: number; y: number }>(
    lights: readonly L[],
    props: readonly PropSpec[],
    propsKey: string,
    alphaOf: (building: PropSpec) => number,
    sleepy: (building: PropSpec) => boolean = () => false,
  ): Set<L> {
    this.alphaOf = alphaOf;
    this.sleepy = sleepy;
    this.lit = [];
    this.pools = [];
    const done = new Set<L>();
    if (!this.scene.textures.exists(propsKey)) return done;
    const built = new Map<PropSpec, boolean>();
    for (const light of lights) {
      if (light.kind !== "window") continue;
      const building = buildingAt(props, light);
      if (!building) continue;
      let lit = built.get(building);
      if (lit === undefined) {
        lit = this.lightBuilding(building, props, propsKey);
        built.set(building, lit);
      }
      if (lit) done.add(light);
    }
    return done;
  }

  addPool(x: number, y: number, width: number, alpha = LAMP_POOL_ALPHA, wake: number | null = null, sleeps: Sleeps = null): Phaser.GameObjects.Image {
    this.ensurePoolTexture();
    const image = this.keep(
      this.scene.add
        .image(Math.round(x), Math.round(y), POOL_TEXTURE)
        .setDisplaySize(width, Math.round((width * POOL_H) / POOL_W))
        .setDepth(this.depth)
        .setTint(POOL_TINT)
        .setBlendMode("ADD")
        .setAlpha(0),
    );
    this.pools.push({ image, alpha, wake, sleeps });
    return image;
  }

  /** For a lamp the player has picked up again. */
  removePool(image: Phaser.GameObjects.Image): void {
    this.pools = this.pools.filter((pool) => pool.image !== image);
    image.destroy();
  }

  update(lamps: number, hour: number, inFront: () => readonly Cover[], view?: CityView): void {
    let covers: readonly Cover[] | null = null;
    for (const { image, alpha, wake, sleeps } of this.pools) {
      const level = (wake === null ? lamps : litLevel(lamps, wake)) * awakeAt(hour, sleeps);
      let seen = level > 0 && (!view || inView(view, image.x - image.displayWidth / 2, image.y - image.displayHeight / 2, image.displayWidth, image.displayHeight));
      if (seen) {
        covers ??= inFront();
        seen = !groundCovered(image, covers);
      }
      image.setVisible(seen);
      if (seen) image.setAlpha(level * alpha);
    }
    for (const { image, pane, building, wake, sleeps } of this.lit) {
      const level = litLevel(lamps, wake) * awakeAt(hour, sleeps);
      const seen = level > 0 && (!view || inView(view, pane.x, pane.y, pane.w, pane.h));
      if (!seen) {
        image.setVisible(false);
        continue;
      }
      covers ??= inFront();
      const showing = paneShowing(pane, building.y, covers);
      image.setVisible(showing > 0).setAlpha(level * this.alphaOf(building));
      if (showing < pane.h) image.setCrop(0, 0, pane.w, showing);
      else if (image.isCropped) image.setCrop();
    }
  }

  private lightBuilding(building: PropSpec, props: readonly PropSpec[], propsKey: string): boolean {
    const atlas = this.scene.textures.get(propsKey);
    const key = `lit:${propsKey}:${building.frame}:${building.x}:${building.y}`;
    const left = building.x - building.ax;
    const top = building.y - building.ay;
    let panes = this.scene.textures.exists(key) ? ((this.scene.textures.get(key).customData as { panes: PaneRect[] }).panes) : null;
    if (!panes) {
      const canvas = this.scene.textures.createCanvas(key, building.w, building.h);
      if (!canvas || !atlas.has(building.frame)) return false;
      const ctx = canvas.getContext();
      const draw = (name: string, x: number, y: number, w: number, h: number) => {
        const frame = atlas.get(name);
        ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, x, y, w, h);
      };
      draw(building.frame, 0, 0, building.w, building.h);
      // Whatever stands in front of the building hides its glass for good.
      ctx.globalCompositeOperation = "destination-out";
      for (const other of props) {
        if (other === building || other.y <= building.y) continue;
        const x = other.x - other.ax - left;
        const y = other.y - other.ay - top;
        if (x >= building.w || y >= building.h || x + other.w <= 0 || y + other.h <= 0) continue;
        for (const name of [other.frame, other.sway?.frame]) if (name && atlas.has(name)) draw(name, x, y, other.w, other.h);
      }
      ctx.globalCompositeOperation = "source-over";
      for (const not of NOT_WINDOWS[building.frame] ?? []) ctx.clearRect(not.x, not.y, not.w, not.h);
      const image = ctx.getImageData(0, 0, building.w, building.h);
      const { data } = image;
      const found = findPanes(data, building.w, building.h, MARKED_WINDOWS[building.frame]);
      for (let i = 0; i < found.mask.length; i += 1) {
        const p = i * 4;
        if (!found.mask[i]) {
          data[p + 3] = 0;
          continue;
        }
        // The pane keeps its own shading, so the frames and reflections still read.
        const shade = data[p + 2] / 255;
        data[p] = 255;
        data[p + 1] = Math.round(132 + 100 * shade * shade);
        data[p + 2] = Math.round(48 + 80 * shade * shade);
      }
      ctx.putImageData(image, 0, 0);
      canvas.refresh();
      panes = found.panes;
      panes.forEach((pane, i) => paneStrips(pane).forEach((strip, j) => canvas.add(`pane${i}-${j}`, 0, strip.x, strip.y, strip.w, strip.h)));
      (canvas.customData as { panes: PaneRect[] }).panes = panes;
    }
    const house = lightsAt(building.x, building.y, HOUSE_LIGHTS.early, HOUSE_LIGHTS.late);
    const abed = this.sleepy(building);
    panes.forEach((pane, i) => {
      const wake = house + ((i * 0.37) % 1) * HOUSE_LIGHTS.roomApart;
      const sleeps = abed ? bedtimeAt(left + pane.x, top + pane.y) : null;
      paneStrips(pane).forEach((strip, j) => {
        const image = this.keep(
          this.scene.add
            .image(left + strip.x, top + strip.y, key, `pane${i}-${j}`)
            .setOrigin(0, 0)
            .setDepth(this.depth + 0.5)
            .setAlpha(0),
        );
        this.lit.push({ image, pane: { ...strip, x: left + strip.x, y: top + strip.y }, building, wake, sleeps });
      });
      if (building.h - (pane.y + pane.h) <= SPILL_REACH) this.addPool(left + pane.x + pane.w / 2, building.y + 6, pane.w + 30, WINDOW_POOL_ALPHA, wake, sleeps);
    });
    return panes.length > 0;
  }

  private ensurePoolTexture(): void {
    if (this.scene.textures.exists(POOL_TEXTURE)) return;
    const canvas = this.scene.textures.createCanvas(POOL_TEXTURE, POOL_W, POOL_H);
    if (!canvas) return;
    const ctx = canvas.getContext();
    const image = ctx.createImageData(POOL_W, POOL_H);
    for (let y = 0; y < POOL_H; y += 1) {
      for (let x = 0; x < POOL_W; x += 1) {
        const far = Math.hypot((x + 0.5) / (POOL_W / 2) - 1, (y + 0.5) / (POOL_H / 2) - 1);
        // Stepped, as the cloud shade is, so it reads as pixel art and not as a smooth gradient.
        const strength = Math.ceil(Math.max(0, 1 - far) ** 1.3 * POOL_STEPS) / POOL_STEPS;
        const p = (y * POOL_W + x) * 4;
        image.data[p] = 255;
        image.data[p + 1] = 255;
        image.data[p + 2] = 255;
        image.data[p + 3] = Math.round(strength * 255);
      }
    }
    ctx.putImageData(image, 0, 0);
    canvas.refresh();
  }
}

/** The biggest picture standing over a light: the house a window belongs to, not the flower box in front of it. */
function buildingAt(props: readonly PropSpec[], at: { x: number; y: number }): PropSpec | null {
  let best: PropSpec | null = null;
  for (const prop of props) {
    const x = at.x - (prop.x - prop.ax);
    const y = at.y - (prop.y - prop.ay);
    if (x < 0 || y < 0 || x > prop.w || y > prop.h) continue;
    if (!best || prop.w * prop.h > best.w * best.h) best = prop;
  }
  return best;
}
