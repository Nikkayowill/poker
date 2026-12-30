import { inView, type CityView } from "./city-view";
import Phaser from "phaser";
import {
  FILM_COLUMNS,
  FILM_FRAMES,
  FILM_OPACITY,
  FILM_SIZE,
  filmDrift,
  filmFrame,
  filmFrameMix,
  filmSheetSize,
  foamMix,
  mirrorAnchorY,
  REFLECT_PROBES,
  type ReflectSource,
  type WaterSpec,
} from "@/lib/stackacres-td/water";

const WATER_FILM_DEPTH = -9.5;
const FOAM_RGB = [156 / 255, 222 / 255, 242 / 255] as const;
const FOAM_ALPHA = 0.8;

const SHIMMER_STEP_MS = 45;
const SHIMMER_WRAP_MS = 600_000;

function textureSize(scene: Phaser.Scene, key: string): { x: number; y: number } | null {
  if (!scene.textures.exists(key)) return null;
  const image = scene.textures.get(key).getSourceImage();
  return { x: image.width, y: image.height };
}

/** The one lake whose film is kept: building it compiles a shader, and the Homestead is entered over and over. */
const KEPT_MASK = "water:homestead";
const LAKE_SOFTEN = 0.8;
const RIVER_SOFTEN = 0.35;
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

const GL_NEAREST = 0x2600;
const GL_CLAMP_TO_EDGE = 0x812f;

type Sampled = Pick<Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper, "minFilter" | "magFilter" | "wrapS" | "wrapT" | "isRenderTexture">;

/** Whether a picture is already read pixel by pixel and held at its edges, as the water needs. One that is drawn to
 *  (the reflections) keeps its own settings whatever is asked. */
export function sampledSharp(texture: Sampled | null | undefined): boolean {
  if (!texture || texture.isRenderTexture) return true;
  return texture.minFilter === GL_NEAREST && texture.magFilter === GL_NEAREST
    && texture.wrapS === GL_CLAMP_TO_EDGE && texture.wrapT === GL_CLAMP_TO_EDGE;
}

/** A water mask's wet pixels, one bit each. */
export interface WetMap {
  width: number;
  height: number;
  bits: Uint8Array;
}

/** From a mask's pixels, four bytes each: wet is a red over half. */
export function wetMap(pixels: ArrayLike<number>, width: number, height: number): WetMap {
  const bits = new Uint8Array(Math.ceil((width * height) / 8));
  for (let i = 0, count = width * height; i < count; i++) if (pixels[i * 4] > 127) bits[i >> 3] |= 1 << (i & 7);
  return { width, height, bits };
}

export function isWet({ width, height, bits }: WetMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const i = y * width + x;
  return (bits[i >> 3] & (1 << (i & 7))) !== 0;
}

interface KeptFilm {
  shader: Phaser.GameObjects.Shader;
  reflection: Phaser.GameObjects.Shader | null;
  base: Phaser.Display.BaseShader;
}

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

export class WaterFilm {
  private shader: Phaser.GameObjects.Shader | null = null;
  private reflection: Phaser.GameObjects.Shader | null = null;
  private base: Phaser.Display.BaseShader | null = null;
  private water: WaterSpec | null = null;
  private maskKey = "";
  private groundKey = "";
  private kept: KeptFilm | null = null;
  /** Where each area's reflections sit on its mask, in mask pixels, by the picture's key. */
  private readonly mirrorBoxes = new Map<string, MirrorBox>();
  /** Each mask once read. Reading the city's back took ten milliseconds of every trip into town; kept, it is a third
   *  of a megabyte. The masks are files and never change. */
  private readonly wet = new Map<string, WetMap>();
  /** The same box for the area on screen, in the ground pixels the shader counts in. */
  private mirrorAt: MirrorBox = { x: 0, y: 0, w: 1, h: 1 };
  private readonly webgl: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
  ) {
    this.webgl = scene.sys.game.renderer.type === Phaser.WEBGL;
  }

  build(water: WaterSpec | null | undefined, maskKey: string, groundKey: string, standing: readonly ReflectSource[] = [], groundScale = 2): void {
    this.kept?.shader.setVisible(false);
    this.kept?.reflection?.setVisible(false);
    this.shader = null;
    this.reflection = null;
    this.base = null;
    this.water = water ?? null;
    this.maskKey = maskKey;
    if (!water || !this.webgl) return;
    if (maskKey === KEPT_MASK && this.kept) {
      if (this.textureStillThere(maskKey, groundKey)) {
        this.groundKey = groundKey;
        this.reflect(water, maskKey, standing);
        this.base = this.kept.base;
        this.shader = this.kept.shader.setVisible(true);
        return;
      }
      // Its pictures were unloaded and loaded again, so it reads ones that are gone. Make it anew, and destroy the old
      // one: nothing else will, it is not one of the map's own objects.
      this.kept.shader.destroy();
      this.kept.reflection?.destroy();
      this.kept = null;
    }
    // Another place's water leaves the Homestead's film alone. It used to be forgotten here, hidden but never
    // destroyed, and a new one compiled on the way home: one more shader left behind for every trip to town.
    const sheet = filmSheetSize();
    const ground = textureSize(this.scene, groundKey);
    if (!ground) return;
    this.groundKey = groundKey;
    const base = new Phaser.Display.BaseShader(`water-film:${maskKey}`, FRAGMENT, undefined, {
      maskSize: { type: "2f", value: { x: water.w * 2, y: water.h * 2 } },
      sheetSize: { type: "2f", value: { x: sheet.width, y: sheet.height } },
      origin: { type: "2f", value: { x: water.x * 2, y: water.y * 2 } },
      frame: { type: "1f", value: 0 },
      frameMix: { type: "1f", value: 0 },
      drift: { type: "1f", value: 0 },
      foamMix: { type: "1f", value: 0 },
      soften: { type: "1f", value: maskKey === KEPT_MASK ? LAKE_SOFTEN : RIVER_SOFTEN },
      // Compute UVs at two samples per world unit, including on
      // the city ground, which ships at one texel per world unit.
      groundSize: { type: "2f", value: { x: ground.x * 2 / groundScale, y: ground.y * 2 / groundScale } },
      clock: { type: "1f", value: 0 },
      still: { type: "1f", value: 0 },
      mirrorOrigin: { type: "2f", value: { x: 0, y: 0 } },
      mirrorSize: { type: "2f", value: { x: 1, y: 1 } },
    });
    this.base = base;
    this.reflect(water, maskKey, standing);
    const made = this.quad(base, water, water.y).setDepth(WATER_FILM_DEPTH);
    if (maskKey === KEPT_MASK) {
      this.kept = { shader: made, reflection: null, base };
      this.shader = made;
    } else {
      this.shader = this.keep(made);
    }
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
      // The Homestead's film outlives the map: point it at the new picture.
      for (const quad of this.kept && maskKey === KEPT_MASK ? [this.kept.shader, this.kept.reflection] : []) {
        quad?.setSampler2D("iChannel3", key, 3);
      }
    }
    if (!target) return;
    // The shader counts in ground pixels, two to a map unit, whatever the mask's own scale; and Phaser rounds the
    // picture up to an even size, so go by what was really made.
    const toGround = 2 / scale;
    this.mirrorAt = { x: box.x * toGround, y: box.y * toGround, w: target.width * toGround, h: target.height * toGround };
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
  }

  /** Lets go of the reflections drawn for a mask whose map has been unloaded. They are drawn again on the way back. */
  release(maskKey: string): void {
    const key = `${maskKey}:reflect`;
    if (maskKey === this.maskKey && this.shader) return;
    this.mirrorBoxes.delete(key);
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
  }

  private waterProbe(maskKey: string, water: WaterSpec): ((x: number, y: number, item: ReflectSource) => boolean) | null {
    if (!this.scene.textures.exists(maskKey)) return null;
    const image = this.scene.textures.get(maskKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    // The mask's own pixels to a map unit, read off the picture: it is stored at the size the water was drawn
    // (shrink_water_masks.py), which is coarser than the two to a unit the reflections are drawn at.
    const scale = image.width / water.w;
    let map = this.wet.get(maskKey);
    if (!map) {
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return null;
      context.drawImage(image, 0, 0);
      map = wetMap(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      this.wet.set(maskKey, map);
    }
    const wet = map;
    return (x, y, item) => {
      const frame = this.scene.textures.getFrame(item.texture, item.frame);
      const middle = x + ((frame?.width ?? 0) * item.scale) / 2;
      return isWet(wet, Math.floor((middle - water.x) * scale), Math.floor((y - water.y) * scale));
    };
  }

  private textureStillThere(maskKey: string, groundKey: string): boolean {
    return this.scene.textures.exists(maskKey) && this.scene.textures.exists(groundKey) && this.scene.textures.exists("water-film");
  }

  mirror(): void {
    if (this.reflection || !this.base || !this.water) return;
    if (this.kept && this.kept.base === this.base) {
      this.kept.reflection ??= this.quad(this.base, this.water, -this.water.y).setScale(1, -1).setDepth(WATER_FILM_DEPTH);
      this.reflection = this.kept.reflection.setVisible(true);
      return;
    }
    this.reflection = this.keep(this.quad(this.base, this.water, -this.water.y).setScale(1, -1).setDepth(WATER_FILM_DEPTH));
  }

  private quad(base: Phaser.Display.BaseShader, water: WaterSpec, y: number): Phaser.GameObjects.Shader {
    const pictures = [this.maskKey, "water-film", this.groundKey, `${this.maskKey}:reflect`];
    const made = this.scene.add.shader(base, water.x, y, water.w, water.h).setOrigin(0, 0);
    // Given sampling options, Phaser sends the picture to the graphics card again, whole: the ground alone is 14 MB in
    // the city and 19 on the Far Field, and entering either stopped the game for it. Every channel starts with options
    // of its own (`repeat`), so they are taken off before the picture is attached. Our pictures are sampled the way
    // the water needs already, unless one happens to be a power of two each way; only that one is given options.
    const channels = made.uniforms as Record<string, { textureData?: object | null }>;
    pictures.forEach((key, i) => {
      const channel = `iChannel${i}`;
      channels[channel].textureData = null;
      made.setSampler2D(channel, key, i, sampledSharp(this.scene.textures.getFrame(key)?.glTexture) ? undefined : {
        minFilter: "nearest",
        magFilter: "nearest",
        wrapS: "clamp_to_edge",
        wrapT: "clamp_to_edge",
      });
    });
    // Phaser 3.90 means to let go of a shader's uniform handles when the shader is destroyed, but walks its
    // uniforms as a list when they are kept by name, so it lets go of none. The renderer keeps every handle, and
    // each handle keeps its compiled program: three dead programs stayed behind for every trip through town and
    // the Far Field. Done here by hand, after Phaser's own clean-up.
    const renderer = this.scene.sys.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    made.once(Phaser.GameObjects.Events.DESTROY, () => {
      const uniforms = made.uniforms as Record<string, { uniformLocation?: Phaser.Renderer.WebGL.Wrappers.WebGLUniformLocationWrapper | null }>;
      for (const uniform of Object.values(uniforms)) {
        if (!uniform.uniformLocation) continue;
        renderer.deleteUniformLocation(uniform.uniformLocation);
        uniform.uniformLocation = null;
      }
    });
    return made;
  }

  update(timeMs: number, reducedMotion: boolean, view?: CityView): void {
    if (!this.shader) return;
    if (view && this.water) {
      const { x, y, w, h } = this.water;
      this.shader.setVisible(inView(view, x, y, w, h));
      this.reflection?.setVisible(inView(view, x, -y - h, w, h));
      if (!this.shader.visible && !this.reflection?.visible) return;
    }
    const ms = reducedMotion ? 0 : timeMs;
    // The shimmer's clock wraps every ten minutes, so a long session never runs the float maths out of digits.
    const clock = Math.floor((ms % SHIMMER_WRAP_MS) / SHIMMER_STEP_MS) * SHIMMER_STEP_MS;
    for (const shader of this.reflection ? [this.shader, this.reflection] : [this.shader]) {
      shader.setUniform("frame.value", filmFrame(ms));
      shader.setUniform("frameMix.value", reducedMotion ? 0 : filmFrameMix(ms));
      shader.setUniform("drift.value", filmDrift(ms));
      shader.setUniform("foamMix.value", foamMix(ms));
      shader.setUniform("clock.value", clock);
      shader.setUniform("still.value", reducedMotion ? 1 : 0);
      shader.setUniform("mirrorOrigin.value.x", this.mirrorAt.x);
      shader.setUniform("mirrorOrigin.value.y", this.mirrorAt.y);
      shader.setUniform("mirrorSize.value.x", this.mirrorAt.w);
      shader.setUniform("mirrorSize.value.y", this.mirrorAt.h);
    }
  }
}

// highp where the GPU has it: the pixel maths reaches 2,000+, which mediump rounds. A phone without it still
// compiles the shader (Phaser throws on a failed compile, which would stop the area loading).
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 resolution;
uniform sampler2D iChannel0;
uniform sampler2D iChannel1;
uniform sampler2D iChannel2;
uniform sampler2D iChannel3;
uniform vec2 maskSize;
uniform vec2 sheetSize;
uniform vec2 groundSize;
uniform vec2 origin;
uniform float frame;
uniform float frameMix;
uniform float drift;
uniform float foamMix;
uniform float soften;
uniform float clock;
uniform float still;
uniform vec2 mirrorOrigin;
uniform vec2 mirrorSize;

varying vec2 fragCoord;

const float SIZE = ${FILM_SIZE.toFixed(1)};
const float COLUMNS = ${FILM_COLUMNS.toFixed(1)};
const float OPACITY = ${FILM_OPACITY.toFixed(3)};
const vec3 FOAM = vec3(${FOAM_RGB.map((c) => c.toFixed(4)).join(", ")});
const float FOAM_ALPHA = ${FOAM_ALPHA.toFixed(2)};
const vec3 SHEEN = vec3(1.0, 0.92, 0.70);
const vec3 GLINT = vec3(1.0, 0.97, 0.86);
const float SHEEN_ALPHA = 0.18;
const float CELL = 7.0;
const float FRAMES = ${FILM_FRAMES.toFixed(1)};
// The painted shallows and deep water, for lifting the deep patches (see LAKE_SOFTEN).
const vec3 SHALLOW = vec3(21.0, 108.0, 153.0) / 255.0;
const float DEEP_G = 58.0 / 255.0;

float hash(vec2 c) {
  return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453);
}

bool isWater(vec2 px) {
  return texture2D(iChannel0, (px + 0.5) / maskSize).r > 0.5;
}

// One sparkle per cell at most, on one pixel of it, growing and fading on its own beat. Returns how far along
// it is (0 to 1 to 0) when this pixel is that sparkle's centre, else 0.
float sparkle(vec2 q) {
  vec2 cell = floor(q / CELL);
  float seed = hash(cell);
  if (seed < 0.78) return 0.0;
  vec2 centre = cell * CELL + floor(vec2(hash(cell + 7.3), hash(cell + 19.1)) * CELL);
  if (abs(q.x - centre.x) + abs(q.y - centre.y) > 0.5) return 0.0;
  float period = 2200.0 + seed * 3200.0;
  float phase = fract(clock / period + hash(cell + 3.7));
  float life = phase / 0.16;
  return life < 1.0 ? 1.0 - abs(life * 2.0 - 1.0) : 0.0;
}

// A short bright dash lying along the water, one row thick: Stardew's wave lines. One per cell at most, on its own
// slow beat, fading in and out in steps. Returns how strong it is here (0 to 1).
float streak(vec2 q) {
  vec2 cell = floor(vec2(q.x / 16.0, q.y / 4.0));
  float seed = hash(cell + 41.0);
  if (seed < 0.72 || mod(q.y, 4.0) >= 1.0) return 0.0;
  float length = 5.0 + floor(hash(cell + 9.2) * 6.0);
  float start = floor(hash(cell + 3.3) * (16.0 - length));
  float at = mod(q.x, 16.0);
  if (at < start || at >= start + length) return 0.0;
  float period = 3200.0 + seed * 4800.0;
  float life = fract(clock / period + hash(cell + 1.7)) / 0.3;
  if (life >= 1.0) return 0.0;
  float rise = 1.0 - abs(life * 2.0 - 1.0);
  return rise > 0.6 ? 1.0 : (rise > 0.25 ? 0.55 : 0.0);
}

float level(float s) {
  return s > 0.66 ? 1.0 : (s > 0.33 ? 0.6 : (s > 0.0 ? 0.3 : 0.0));
}

void main() {
  // The ground picture's pixel under this fragment: two to a map unit, counted from the quad's top left.
  vec2 px = floor(vec2(fragCoord.x, resolution.y - fragCoord.y) * 2.0);
  vec4 mask = texture2D(iChannel0, (px + 0.5) / maskSize);
  float filmed = step(0.5, mask.r);
  float dashes = mask.g > 0.75 ? 2.0 : (mask.g > 0.25 ? 1.0 : 0.0);
  float foam = dashes == 1.0 ? 1.0 - foamMix : (dashes == 2.0 ? foamMix : 0.0);
  if (filmed + foam < 0.02) discard;

  vec2 gp = px + origin;
  vec3 colour = vec3(0.0);
  float alpha = 0.0;

  if (filmed > 0.5) {
    // 1. Ripple: the ground read from a pixel or two to the side, row by row, on rolling waves.
    float wave = sin(gp.y * 0.42 + clock * 0.0021 + sin(gp.x * 0.045 + clock * 0.0007) * 2.2);
    float amp = (1.6 + 0.9 * sin(gp.x * 0.011 + clock * 0.0004)) * (1.0 - still);
    float dx = floor(wave * amp + 0.5);
    vec2 src = px;
    if (dx != 0.0 && isWater(px + vec2(dx, 0.0))) src = px + vec2(dx, 0.0);
    colour = texture2D(iChannel2, (src + origin + 0.5) / groundSize).rgb;
    // Deep patches lifted toward the shallows, in proportion to how deep they are painted.
    float deep = clamp((SHALLOW.g - colour.g) / (SHALLOW.g - DEEP_G), 0.0, 1.0);
    colour = mix(colour, SHALLOW, deep * soften);

    // Reflections: whatever stands at the water's edge, upside down under its feet, rippling sideways and
    // broken into rows. It is premultiplied, so it adds its own colour and lets the water show through the rest.
    float shake = floor(sin(gp.y * 0.5 + clock * 0.0024 + gp.x * 0.02) * 1.5 * (1.0 - still) + 0.5);
    // The reflections' picture covers only the box they fall in; outside it there is nothing to add. It is read
    // from the far end of the mask, as it always has been.
    vec2 mirrorUv = (vec2(px.x + shake + 0.5, maskSize.y - (px.y + 0.5)) - mirrorOrigin) / mirrorSize;
    vec4 mirrored = mirrorUv.x < 0.0 || mirrorUv.x > 1.0 || mirrorUv.y < 0.0 || mirrorUv.y > 1.0
      ? vec4(0.0)
      : texture2D(iChannel3, mirrorUv);
    float rows = mod(px.y, 2.0) < 1.0 ? 1.0 : 0.7;
    colour = colour * (1.0 - 0.6 * rows * mirrored.a) + mirrored.rgb * 0.6 * rows;

    // 2. The film of light, each frame melting into the next.
    vec2 p = mod(px + origin + vec2(0.0, drift), SIZE);
    vec2 cell = vec2(mod(frame, COLUMNS), floor(frame / COLUMNS)) * SIZE;
    float next = mod(frame + 1.0, FRAMES);
    vec2 cellNext = vec2(mod(next, COLUMNS), floor(next / COLUMNS)) * SIZE;
    vec3 film = mix(
      texture2D(iChannel1, (cell + p + 0.5) / sheetSize).rgb,
      texture2D(iChannel1, (cellNext + p + 0.5) / sheetSize).rgb,
      frameMix
    );
    colour = mix(colour, film, OPACITY);

    // 3. Sheen: slow diagonal bands of sky light, broken up by a second slow wave, cut to flat steps.
    float u = (gp.x * 0.55 + gp.y * 0.35) / 90.0 - clock / 9000.0;
    float band = smoothstep(0.55, 1.0, sin(u * 6.2832) * 0.5 + 0.5);
    float swell = sin(gp.x / 37.0 + clock / 5000.0) * sin(gp.y / 23.0 - clock / 7000.0) * 0.5 + 0.5;
    float sheen = floor(band * (0.35 + 0.65 * swell) * 4.0) / 4.0;
    colour = mix(colour, SHEEN, sheen * SHEEN_ALPHA);

    // Wave lines: bright dashes on the brighter swells, drifting slowly along.
    if (still < 0.5) {
      float lines = streak(vec2(gp.x + floor(clock / 260.0), gp.y)) * smoothstep(0.25, 0.6, swell + band * 0.2);
      colour = mix(colour, vec3(0.80, 0.93, 0.99), lines * 0.5);
    }

    // Shore light: the water clearest and palest right by the bank, as Stardew's shallows are.
    float land3 = (isWater(px + vec2(3.0, 0.0)) ? 0.0 : 1.0) + (isWater(px - vec2(3.0, 0.0)) ? 0.0 : 1.0) + (isWater(px + vec2(0.0, 3.0)) ? 0.0 : 1.0) + (isWater(px - vec2(0.0, 3.0)) ? 0.0 : 1.0);
    float land7 = (isWater(px + vec2(7.0, 0.0)) ? 0.0 : 1.0) + (isWater(px - vec2(7.0, 0.0)) ? 0.0 : 1.0) + (isWater(px + vec2(0.0, 7.0)) ? 0.0 : 1.0) + (isWater(px - vec2(0.0, 7.0)) ? 0.0 : 1.0);
    colour = mix(colour, vec3(0.60, 0.86, 0.95), min(0.30, land3 * 0.10 + land7 * 0.045));

    // 4. Glints: the sparkle's own pixel, and its four neighbours once it is bright enough to be a cross.
    if (still < 0.5) {
      float cluster = smoothstep(0.30, 0.65, swell + band * 0.25);
      float own = level(sparkle(gp));
      float arm = max(
        max(sparkle(gp + vec2(1.0, 0.0)), sparkle(gp - vec2(1.0, 0.0))),
        max(sparkle(gp + vec2(0.0, 1.0)), sparkle(gp - vec2(0.0, 1.0)))
      );
      float glint = max(own, arm > 0.33 ? 0.7 : 0.0) * cluster;
      colour = mix(colour, GLINT, glint * 0.85);
    }
    alpha = 1.0;
  }

  // 5. Foam over everything, premultiplied as Phaser blends.
  colour = colour * alpha;
  colour = mix(colour, FOAM, FOAM_ALPHA * foam);
  alpha = mix(alpha, 1.0, FOAM_ALPHA * foam);
  gl_FragColor = vec4(colour, alpha);
}
`;
