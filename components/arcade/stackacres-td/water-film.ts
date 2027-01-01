import type { AreaSpec } from "./scene-settings";
import { includeBanks, shoreDepth } from "@/lib/stackacres-td/water-depth";
import { WATER_FRAGMENT, WATER_STYLE } from "./water-shader";
import type { CityView } from "./city-view";
import Phaser from "phaser4";
import {
  mirrorAnchorY,
  REFLECT_PROBES,
  type ReflectSource,
  type WaterSpec,
} from "@/lib/stackacres-td/water";

const WATER_FILM_DEPTH = -9.5;
const NOISE = ["acres:swell", "acres:ripple"];
const REFLECT_TINT = 0x8fb4d6;
const REFLECT_ALPHA = 0.9;

interface MirrorBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Room around the reflections, in mask pixels, so the box seldom has to be remade. */
const MIRROR_MARGIN = 64;

/** The box around the reflections, on even pixels and inside the mask. Outside the mask nothing was ever drawn.
 *  Even, because Phaser makes a drawn-to picture an even size and an odd box would be stretched to fill it. */
export function mirrorBox(around: { left: number; top: number; right: number; bottom: number }, width: number, height: number): MirrorBox {
  const even = (n: number, up: boolean) => (up ? Math.ceil(n / 2) : Math.floor(n / 2)) * 2;
  const x = Math.max(0, even(around.left - MIRROR_MARGIN, false));
  const y = Math.max(0, even(around.top - MIRROR_MARGIN, false));
  const right = Math.min(even(width, true), even(around.right + MIRROR_MARGIN, true));
  const bottom = Math.min(even(height, true), even(around.bottom + MIRROR_MARGIN, true));
  return { x, y, w: Math.max(2, right - x), h: Math.max(2, bottom - y) };
}

const CELL = 32;

/** A water mask's wet pixels, one bit each. */
export interface WetMap {
  width: number;
  height: number;
  bits: Uint8Array;
  /** Occupied cells after restoring the painted banks, including narrow streams. */
  cells: Uint8Array;
}

/** From a mask's pixels, four bytes each: wet is a red over half. */
export function wetMap(pixels: ArrayLike<number>, width: number, height: number): WetMap {
  const bits = new Uint8Array(Math.ceil((width * height) / 8));
  const columns = Math.ceil(width / CELL);
  const cells = new Uint8Array(columns * Math.ceil(height / CELL));
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / CELL) * columns;
    for (let x = 0, i = y * width; x < width; x++, i++) {
      if (pixels[i * 4] <= 127) continue;
      bits[i >> 3] |= 1 << (i & 7);
      cells[row + Math.floor(x / CELL)] = 1;
    }
  }
  return { width, height, bits, cells };
}

/** Crop in mask coordinates. The fishing view above the map sees the same mask upside down. */
export function visibleWater(map: WetMap, water: WaterSpec, view: CityView, flipped: boolean): MirrorBox | null {
  const columns = Math.ceil(map.width / CELL);
  const rows = Math.ceil(map.height / CELL);
  // Allow one texel of overlap for sampling and fractional camera edges.
  const x0 = Math.max(0, Math.floor((view.x - water.x - 1) / CELL));
  const x1 = Math.min(columns - 1, Math.floor((view.right - water.x + 1) / CELL));
  const y0 = Math.max(0, Math.floor(((flipped ? -view.bottom : view.y) - water.y - 1) / CELL));
  const y1 = Math.min(rows - 1, Math.floor(((flipped ? -view.y : view.bottom) - water.y + 1) / CELL));
  let left = columns, top = rows, right = -1, bottom = -1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!map.cells[y * columns + x]) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = y;
    }
  }
  if (right < 0) return null;
  const x = Math.max(0, left * CELL - 1);
  const y = Math.max(0, top * CELL - 1);
  return { x, y, w: Math.min(map.width, (right + 1) * CELL + 1) - x, h: Math.min(map.height, (bottom + 1) * CELL + 1) - y };
}

export function isWet({ width, height, bits }: WetMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const i = y * width + x;
  return (bits[i >> 3] & (1 << (i & 7))) !== 0;
}

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

export class WaterFilm {
  private shader: Phaser.GameObjects.Shader | null = null;
  private reflection: Phaser.GameObjects.Shader | null = null;
  private seconds = 0;
  private water: WaterSpec | null = null;
  private maskKey = "";
  /** Where each area's reflections sit on its mask, in mask pixels, by the picture's key. */
  private readonly mirrorBoxes = new Map<string, MirrorBox>();
  /** Cached until the area art is unloaded. */
  private readonly wet = new Map<string, WetMap & { depth: Uint8Array }>();

  /** Read the same bytes uploaded to Beam, without a GPU readback. */
  fishOpacity(x: number, y: number): number {
    const map = this.wet.get(this.maskKey);
    if (!map || !this.water) return 0.2;
    const u = Math.floor(x - this.water.x);
    const v = Math.floor(y - this.water.y);
    if (!isWet(map, u, v)) return 0;
    const depth = map.depth[(v * map.width + u) * 4] / 255;
    return 0.24 - 0.13 * depth;
  }
  /** The same box for the area on screen, in world units. */
  private mirrorAt: MirrorBox = { x: 0, y: 0, w: 1, h: 1 };
  private readonly webgl: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
  ) {
    this.webgl = scene.sys.game.renderer.type === Phaser.WEBGL;
    if (this.webgl) this.bakeNoise();
  }

  private bakeNoise(): void {
    NOISE.forEach((key, i) => {
      if (this.scene.textures.exists(key)) return;
      const target = this.scene.textures.addDynamicTexture(key, 256, 256);
      if (!target) return;
      // Even periods tile across the staggered simplex lattice.
      const cells = i ? [16, 12] : [8, 6];
      const noise = this.scene.add.noisesimplex2d({
        noiseCells: cells, noisePeriod: cells, noiseSeed: [7 + i, 19 + i], noiseIterations: 2,
      }, 128, 128, 256, 256);
      target.draw(noise).render();
      noise.destroy();
    });
  }

  build(area: AreaSpec, maskKey: string, standing: readonly ReflectSource[], ground: Phaser.GameObjects.Image): void {
    const { water } = area;
    this.shader = this.reflection = null;
    this.water = water ?? null;
    this.maskKey = maskKey;
    if (!water || !this.webgl || !this.scene.textures.exists(maskKey)) return;
    if (!this.wet.has(maskKey)) this.prepareMask(maskKey, water, ground, area.ambient?.pond ?? [], area.tile);
    this.reflect(water, maskKey, standing);
    if (this.scene.textures.exists(maskKey + ":depth")) this.shader = this.quad(water, water.y);
  }

  /**
   * Draws what stands at the water's edge, upside down, into a picture the shader reads.
   *
   * That picture used to be as big as the whole mask: on the Homestead 3,584 by 2,688, which is 37 MB of memory,
   * for reflections that fill a quarter of one per cent of it. It is now only as big as the box around the
   * reflections, and the shader is told where on the mask that box sits.
   */
  private reflect(water: WaterSpec, maskKey: string, standing: readonly ReflectSource[]): void {
    const key = `${maskKey}:reflect`;
    const scale = water.scale ?? 2;
    const full = { w: water.w * scale, h: water.h * scale };
    const wet = this.waterProbe(maskKey, water);
    const stamps: { item: ReflectSource; x: number; y: number }[] = [];
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const item of wet ? standing : []) {
      if (!REFLECT_PROBES.some((dy) => wet!(item.x + 0, item.foot + dy, item))) continue;
      const frame = this.scene.textures.getFrame(item.texture, item.frame);
      if (!frame) continue;
      const x = (item.x - water.x) * scale;
      const y = (mirrorAnchorY(item.y, item.foot) - water.y) * scale;
      stamps.push({ item, x, y });
      // Flipped, so it hangs upward from `y`.
      left = Math.min(left, x);
      right = Math.max(right, x + frame.realWidth * item.scale * scale);
      top = Math.min(top, y - frame.realHeight * item.scale * scale);
      bottom = Math.max(bottom, y);
    }
    const wanted = stamps.length === 0
      ? { x: 0, y: 0, w: 2, h: 2 }
      : mirrorBox({ left, top, right, bottom }, full.w, full.h);
    const held = this.mirrorBoxes.get(key);
    let target = this.scene.textures.exists(key) ? (this.scene.textures.get(key) as Phaser.Textures.DynamicTexture) : null;
    // Kept while it still covers everything: a tree felled or grown back rarely moves the box.
    const box = target && held && held.x <= wanted.x && held.y <= wanted.y && held.x + held.w >= wanted.x + wanted.w && held.y + held.h >= wanted.y + wanted.h
      ? held : wanted;
    if (box !== held) {
      if (target) this.scene.textures.remove(key);
      target = this.scene.textures.addDynamicTexture(key, box.w, box.h);
      this.mirrorBoxes.set(key, box);
    }
    if (!target) return;
    this.mirrorAt = { x: box.x / scale, y: box.y / scale, w: target.width / scale, h: target.height / scale };
    target.clear();
    for (const { item, x, y } of stamps) {
      target.stamp(item.texture, item.frame, x - box.x, y - box.y, {
        originX: 0,
        originY: 0,
        scaleX: item.scale * scale,
        scaleY: -item.scale * scale,
        alpha: REFLECT_ALPHA,
        tint: REFLECT_TINT,
      });
    }
    target.render();
  }

  /** Lets go of the reflections drawn for a mask whose map has been unloaded. They are drawn again on the way back. */
  release(maskKey: string): void {
    const key = `${maskKey}:reflect`;
    if (maskKey === this.maskKey && this.shader) return;
    this.mirrorBoxes.delete(key);
    this.wet.delete(maskKey);
    if (this.scene.textures.exists(maskKey + ":depth")) this.scene.textures.remove(maskKey + ":depth");
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
  }

  private prepareMask(maskKey: string, water: WaterSpec, ground: Phaser.GameObjects.Image, pond: readonly (readonly number[])[], tile: number): void {
    // Homestead and Empire store one pixel per 16-unit tile. Expand
    // before measuring so a wave can advance a pixel at a time.
    const { x, y, w, h } = water;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.imageSmoothingEnabled = false;
    context.drawImage(this.scene.textures.get(maskKey).getSourceImage() as HTMLImageElement, 0, 0, w, h);
    const pixels = context.getImageData(0, 0, w, h).data;
    context.drawImage(ground.texture.getSourceImage() as HTMLImageElement, -x, -y, ground.displayWidth, ground.displayHeight);
    includeBanks(pixels, context.getImageData(0, 0, w, h).data, water, pond, tile);
    const depth = shoreDepth(pixels, w, h, 1);
    this.wet.set(maskKey, { ...wetMap(pixels, w, h), depth });
    this.scene.textures.addUint8Array(maskKey + ":depth", depth, w, h);
  }

  private waterProbe(maskKey: string, water: WaterSpec): ((x: number, y: number, item: ReflectSource) => boolean) | null {
    const wet = this.wet.get(maskKey);
    if (!wet) return null;
    return (x, y, item) => {
      const frame = this.scene.textures.getFrame(item.texture, item.frame);
      const middle = x + ((frame?.width ?? 0) * item.scale) / 2;
      return isWet(wet, Math.floor(middle - water.x), Math.floor(y - water.y));
    };
  }

  mirror(): void {
    if (!this.reflection && this.shader && this.water) {
      this.reflection = this.quad(this.water, -this.water.y).setScale(1, -1);
    }
  }

  private quad(water: WaterSpec, y: number): Phaser.GameObjects.Shader {
    const { x, w, h } = this.mirrorAt;
    // Beam applies camera scroll and zoom to this map-sized quad. Its
    // interpolated UVs therefore already invert the camera transform.
    return this.keep(this.scene.add.shader({
      name: "StackAcresWater",
      fragmentSource: WATER_FRAGMENT,
      initialUniforms: {
        uDepth: 0, uSwell: 1, uRipple: 2, uMirror: 3,
        uOrigin: [water.x, water.y], uSize: [water.w, water.h],
        uMirrorBox: [x, this.mirrorAt.y, w, h],
        ...WATER_STYLE,
      },
      setupUniforms: (set: (name: string, value: number) => void) => set("uSeconds", this.seconds),
    }, water.x, y, water.w, water.h, [this.maskKey + ":depth", ...NOISE, this.maskKey + ":reflect"])
      .setOrigin(0, 0).setDepth(WATER_FILM_DEPTH));
  }

  private crop(shader: Phaser.GameObjects.Shader, water: WaterSpec, map: WetMap, view: CityView, flipped: boolean): void {
    const box = visibleWater(map, water, view, flipped);
    shader.setVisible(box !== null);
    if (!box) return;
    const x = water.x + box.x;
    const y = (flipped ? -1 : 1) * (water.y + box.y);
    if (shader.x === x && shader.y === y && shader.width === box.w && shader.height === box.h) return;
    // Keep the original UVs so waves, shore depth and reflections stay anchored as cells come and go.
    const u0 = box.x / water.w, u1 = (box.x + box.w) / water.w;
    const v0 = 1 - box.y / water.h, v1 = 1 - (box.y + box.h) / water.h;
    shader.setPosition(x, y).setSize(box.w, box.h);
    shader.setTextureCoordinates(u0, v0, u1, v0, u0, v1, u1, v1);
  }

  update(timeMs: number, reducedMotion: boolean, view: CityView): void {
    if (!this.shader || !this.water) return;
    const map = this.wet.get(this.maskKey);
    if (!map) return;
    this.crop(this.shader, this.water, map, view, false);
    if (this.reflection) this.crop(this.reflection, this.water, map, view, true);
    this.seconds = reducedMotion ? 0 : timeMs / 1000;
  }
}
