import Phaser from "phaser4";
import { sunlightAt, type Sunlight } from "@/lib/stackacres-td/daylight";
import { DAYLIGHT_DEPTH } from "./daylight-layer";
import { standWhere, type WindSway } from "./wind-sway";

const CLOUD_DEPTH = 8_900;
const RAY_DEPTH = DAYLIGHT_DEPTH + 2;
const RAY_TEXTURE = "sun-ray";
const RAY_W = 96;
const RAY_H = 320;
const RAY_SPOTS: readonly [number, number, number, number][] = [
  [0.02, -0.38, 0.9, 0.16],
  [0.13, -0.35, 0.55, 0.08],
  [0.25, -0.4, 1, 0.2],
  [0.36, -0.36, 0.5, 0.07],
  [0.47, -0.39, 0.85, 0.14],
  [0.6, -0.34, 0.6, 0.1],
  [0.72, -0.4, 1, 0.19],
  [0.85, -0.37, 0.5, 0.08],
  [0.96, -0.35, 0.8, 0.15],
];
const CLOUD_TEXTURE = "cloud-shade";
const CLOUD_SIZES: readonly [number, number][] = [
  [112, 64],
  [84, 50],
  [136, 78],
  [96, 58],
  [124, 70],
];
const CLOUD_COUNT = CLOUD_SIZES.length;
const CLOUD_SPEED = 16;
const CLOUD_DRIFT_Y = 0.18;
const RAY_ALPHA = 0.46;
const CLOUD_ALPHA = 0.5;
const CANOPY_ALPHA = 0.3;
/** How far down a treetop the sun reaches. It fades out over that, so there is no line across the tree. */
const CANOPY_LIT = 0.7;
const CANOPY_TINT = 0xffd27a;
const RAY_TINT = 0xffe2a0;
const SAMPLE_MS = 1000;

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

interface CloudShade {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  speed: number;
}

export class SunlightLayer {
  private rays: { image: Phaser.GameObjects.Image; weight: number; phase: number }[] = [];
  private seeded = false;
  private viewCentre = { x: 0, y: 0 };
  private clouds: CloudShade[] = [];
  private canopies: { lit: Phaser.GameObjects.Image; canopy: Phaser.GameObjects.Image }[] = [];
  private sun: Sunlight = sunlightAt(12);
  private sampledAt = Number.NEGATIVE_INFINITY;
  private lastTime = 0;
  private indoor = false;
  private rayStrength = 1;
  private skyStrength = 1;
  private readonly webgl: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
    private readonly wind: WindSway,
  ) {
    this.webgl = scene.sys.game.renderer.type === Phaser.WEBGL;
  }

  /** Called on entering an area, after the area's objects were cleared and before its props are built. `rayStrength`
   *  thins the shafts where the ground is pale enough to bleach under them. */
  build(mapWidth: number, mapHeight: number, indoor: boolean, rayStrength = 1): void {
    this.indoor = indoor;
    this.rayStrength = rayStrength;
    this.rays = [];
    this.clouds = [];
    this.canopies = [];
    this.sampledAt = Number.NEGATIVE_INFINITY;
    this.seeded = false;
    if (indoor) return;
    this.makeTextures();
    this.rays = RAY_SPOTS.map(([, lean, weight, , ], i) => {
      const image = this.keep(
        this.scene.add
          .image(0, 0, RAY_TEXTURE)
          .setOrigin(0.5, 0)
          .setScrollFactor(0)
          .setRotation(lean)
          .setDepth(RAY_DEPTH)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(RAY_TINT)
          .setAlpha(0),
      );
      return { image, weight, phase: i * 1.3 };
    });
    for (let i = 0; i < CLOUD_COUNT; i += 1) {
      const image = this.keep(
        this.scene.add
          .image(0, 0, `${CLOUD_TEXTURE}-${i}`)
          .setOrigin(0, 0)
          .setDepth(CLOUD_DEPTH + i)
          .setAlpha(0),
      );
      if (this.webgl) image.setBlendMode(Phaser.BlendModes.MULTIPLY);
      this.clouds.push({
        image,
        x: (mapWidth / CLOUD_COUNT) * i + ((i * 97) % 120),
        y: ((i * 211 + 37) % Math.max(1, mapHeight - image.height)),
        speed: CLOUD_SPEED * (0.85 + (i % 3) * 0.15),
      });
    }
  }

  /** Returns the sunlit copy it lays over the crown, which stands as still as the crown does, or null indoors. */
  lightCanopy(canopy: Phaser.GameObjects.Image, x: number, y: number, amp: number, rustle: boolean): Phaser.GameObjects.Image | null {
    if (this.indoor) return null;
    const lit = this.keep(
      standWhere(this.scene.add.image(0, 0, canopy.texture.key, canopy.frame.name), canopy)
        .setDepth(canopy.depth + 0.1)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(CANOPY_TINT)
        .setAlpha(0),
    );
    lit.setCrop(0, 0, canopy.frame.width, Math.round(canopy.frame.height * CANOPY_LIT));
    this.wind.add(lit, x, y, amp, rustle);
    this.canopies.push({ lit, canopy });
    return lit;
  }

  /** How hard the sun is today beside a fair day: a heatwave's shafts are heavy, a winter's thin. */
  setSkyStrength(strength: number): void {
    this.skyStrength = strength;
  }

  /** `overcast` is how far rain has come on, from 0 to 1: at 1 there are no shafts and no lit treetops, only the
   *  cloud shade, moving. */
  update(timeMs: number, hour: number, reducedMotion: boolean, view: Phaser.Geom.Rectangle, overcast = 0): void {
    if (this.indoor) return;
    const delta = Math.min(100, timeMs - this.lastTime);
    this.lastTime = timeMs;
    if (timeMs - this.sampledAt >= SAMPLE_MS) {
      this.sampledAt = timeMs;
      this.sun = sunlightAt(hour);
    }
    const shine = 1 - overcast;
    const camera = this.scene.cameras.main;
    for (const { lit, canopy } of this.canopies) {
      // The scenery grid updates before sunlight, including the first frame back in view.
      if (lit.cameraFilter & camera.id) continue;
      const glow = CANOPY_ALPHA * this.sun.canopy * canopy.alpha * shine;
      // The first sets whether it is drawn at all, the second its corners.
      lit.setVisible(canopy.visible).setAlpha(glow).setAlpha(glow, glow, 0, 0).setScale(canopy.scaleX, canopy.scaleY);
      // A crown jumps aside under the axe, and its light goes with it.
      lit.setPosition(canopy.x, canopy.y);
    }
    const zoom = camera.zoom || 1;
    const viewW = camera.width / zoom;
    const viewH = camera.height / zoom;
    const screenLeft = camera.width / 2 - viewW / 2;
    const screenTop = camera.height / 2 - viewH / 2;
    this.rays.forEach((ray, i) => {
      const [at, , , width] = RAY_SPOTS[i];
      const t = reducedMotion ? 0 : timeMs / 1000;
      const breath = 0.72 + 0.28 * Math.sin(t / 4.1 + ray.phase);
      const sway = Math.sin(t / 7.3 + ray.phase * 2) * viewW * 0.02;
      ray.image.setPosition(screenLeft + at * viewW + sway, screenTop - viewH * 0.04);
      ray.image.setDisplaySize(viewW * width, viewH * 1.3);
      ray.image.setAlpha(Math.min(1, RAY_ALPHA * this.sun.rays * ray.weight * breath * shine * this.rayStrength * this.skyStrength));
    });
    const jumped = Math.hypot(view.centerX - this.viewCentre.x, view.centerY - this.viewCentre.y) > view.width;
    this.viewCentre = { x: view.centerX, y: view.centerY };
    if ((!this.seeded || jumped) && view.width > 0) {
      this.seeded = true;
      this.clouds.forEach((cloud, i) => {
        cloud.x = view.x - 80 + ((i + 0.3) / this.clouds.length) * (view.width + 160);
        cloud.y = view.y - 40 + ((i * 211 + 37) % Math.max(1, Math.round(view.height + 40)));
      });
    }
    const left = view.x - 160;
    const right = view.right + 160;
    const top = view.y - 96;
    const bottom = view.bottom + 96;
    this.clouds.forEach((cloud, i) => {
      cloud.image.setAlpha(CLOUD_ALPHA * this.sun.clouds);
      if (!reducedMotion) {
        cloud.x += (cloud.speed * delta) / 1000;
        cloud.y += (cloud.speed * CLOUD_DRIFT_Y * delta) / 1000;
      }
      const w = cloud.image.width;
      const h = cloud.image.height;
      if (cloud.x > right || cloud.x + w < left - 400) {
        cloud.x = left - w - ((i * 61) % 120);
        cloud.y = top + Math.random() * Math.max(1, bottom - top - h);
      } else if (cloud.y > bottom || cloud.y + h < top - 200) {
        cloud.y = top - h + ((i * 41) % 60);
        cloud.x = left + Math.random() * Math.max(1, right - left - w);
      }
      cloud.image.setPosition(Math.round(cloud.x), Math.round(cloud.y));
    });
  }

  private makeTextures(): void {
    const textures = this.scene.textures;
    if (!textures.exists(RAY_TEXTURE)) {
      const canvas = textures.createCanvas(RAY_TEXTURE, RAY_W, RAY_H);
      if (canvas) {
        const ctx = canvas.getContext();
        const image = ctx.createImageData(RAY_W, RAY_H);
        for (let y = 0; y < RAY_H; y += 1) {
          const v = y / RAY_H;
          const fall = v < 0.06 ? v / 0.06 : Math.max(0, 1 - (v - 0.06) / 0.86) ** 1.25;
          for (let x = 0; x < RAY_W; x += 1) {
            const u = (x / RAY_W) * 2 - 1;
            const body = Math.max(0, 1 - u * u);
            const bell = 0.55 * body ** 3.2 + 0.45 * body ** 1.1;
            const p = (y * RAY_W + x) * 4;
            image.data[p] = 255;
            image.data[p + 1] = 255;
            image.data[p + 2] = 255;
            image.data[p + 3] = Math.round(255 * bell * fall);
          }
        }
        ctx.putImageData(image, 0, 0);
        canvas.refresh();
      }
    }
    CLOUD_SIZES.forEach(([w, h], i) => {
      const key = `${CLOUD_TEXTURE}-${i}`;
      if (textures.exists(key)) return;
      const canvas = textures.createCanvas(key, w, h);
      if (!canvas) return;
      const ctx = canvas.getContext();
      const field = new Float32Array(w * h);
      const lobes = 5 + (i % 3);
      for (let k = 0; k < lobes; k += 1) {
        const t = (k + 0.5) / lobes;
        const cx = w * (0.14 + t * 0.72) + Math.sin(k * 2.3 + i) * w * 0.05;
        const cy = h * 0.5 + Math.cos(k * 1.7 + i * 2) * h * 0.16;
        const rx = w * (0.15 + 0.09 * Math.sin(t * Math.PI));
        const ry = h * (0.28 + 0.12 * Math.cos(k + i));
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const ragged = 1 + 0.08 * Math.sin(x * 0.9 + k) * Math.cos(y * 1.1 - k);
            const d = 1 - Math.hypot((x - cx) / rx, (y - cy) / ry) * ragged;
            if (d > field[y * w + x]) field[y * w + x] = d;
          }
        }
      }
      const image = ctx.createImageData(w, h);
      for (let p = 0; p < w * h; p += 1) {
        const d = field[p];
        const a = d <= 0 ? 0 : d < 0.06 ? 0.2 : d < 0.13 ? 0.4 : d < 0.21 ? 0.6 : d < 0.3 ? 0.8 : 1;
        image.data[p * 4] = 150;
        image.data[p * 4 + 1] = 160;
        image.data[p * 4 + 2] = 190;
        image.data[p * 4 + 3] = Math.round(a * 255);
      }
      ctx.putImageData(image, 0, 0);
      canvas.refresh();
    });
  }
}
