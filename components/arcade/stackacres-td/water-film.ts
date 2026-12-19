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

/** Over the ground picture (-10), under the critters on the water (-9), beds and everything standing. */
const WATER_FILM_DEPTH = -9.5;
/** Foam is Stardew's pale blue, laid on nearly solid. */
const FOAM_RGB = [156 / 255, 222 / 255, 242 / 255] as const;
const FOAM_ALPHA = 0.8;

/** The shimmer moves in steps this long (about twenty a second) and its clock wraps after this long. */
const SHIMMER_STEP_MS = 45;
const SHIMMER_WRAP_MS = 600_000;

/** A texture's size as a shader uniform, or null while it is not loaded. */
function textureSize(scene: Phaser.Scene, key: string): { x: number; y: number } | null {
  if (!scene.textures.exists(key)) return null;
  const image = scene.textures.get(key).getSourceImage();
  return { x: image.width, y: image.height };
}

/**
 * The one lake whose film is made once and kept: building it compiles a shader, and the Homestead is entered
 * over and over (every return from the City) with its pictures never dropped. Another place's pictures go when
 * he leaves it, so its film is rebuilt each time.
 */
const KEPT_MASK = "water:homestead";
/** The lake is nearly half deep water, so the painted picture reads dark and blotchy next to the river; this
 *  brings the deep patches most of the way up to the shallows and leaves the rest as depth. */
const LAKE_SOFTEN = 0.8;
/** The river is milder: its deep patches are fewer, but it is still blotchy beside Stardew's flat blue. */
const RIVER_SOFTEN = 0.35;
/** The reflections: stood things drawn upside down under their feet, tinted like the water, laid over it by this much. */
const REFLECT_TINT = 0x8fb4d6;
const REFLECT_ALPHA = 0.9;
/** The reflection picture's size is the mask's: two px to a map unit. */
const REFLECT_PX = 2;

interface KeptFilm {
  shader: Phaser.GameObjects.Shader;
  reflection: Phaser.GameObjects.Shader | null;
  base: Phaser.Display.BaseShader;
}

type Keep = <T extends Phaser.GameObjects.GameObject>(object: T) => T;

/**
 * The lake's shimmer, drawn by one small shader over the water's box. lib/stackacres-td/water.ts has the timing
 * of the film and foam.
 *
 * It reads three pictures: the area's mask (areas/<area>/water.png: red where water shows, green which set of
 * foam dashes a pixel is in), the film's ten frames (common/water-film.png), and the area's own ground picture.
 * Per pixel, in whole ground-picture px so it stays as crisp as the ground under it:
 *
 *   1. RIPPLE. The ground is read again a pixel or two to the side, row by row, on rolling waves. The shore,
 *      the trees and the sky baked into the lake wobble the way a reflection does. A pixel only borrows from
 *      another water pixel, so the dock, the lily pads and the bank never smear into it.
 *   2. FILM. Stardew's drifting film of light on top, as before.
 *   3. SHEEN. Slow warm bands of sky light sliding across, in a few flat steps rather than a smooth blur.
 *   4. GLINTS. Sparkles that grow from one pixel to a small cross and fade, scattered and clustered on the
 *      brighter swells, stepping at about ten frames a second like the rest of the art.
 *   5. FOAM. The pale dashes round the shore, over everything.
 *
 * The painted lake (its deep water, the stones on the bottom, the shadows under the dock and lily pads) is in
 * the ground picture. Under prefers-reduced-motion the ripple and the glints go away and the sheen holds
 * still. The Canvas renderer has no shaders, so there the lake is just the painted picture.
 */
export class WaterFilm {
  private shader: Phaser.GameObjects.Shader | null = null;
  /** The film mirrored above the map's top edge, over the ground's own mirror (see `mirror`). */
  private reflection: Phaser.GameObjects.Shader | null = null;
  private base: Phaser.Display.BaseShader | null = null;
  private water: WaterSpec | null = null;
  private maskKey = "";
  private groundKey = "";
  private kept: KeptFilm | null = null;
  private readonly webgl: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly keep: Keep,
  ) {
    this.webgl = scene.sys.game.renderer.type === Phaser.WEBGL;
  }

  /**
   * Called on entering an area, after the area's objects were cleared. No `water`, no film (see AreaSpec).
   * `standing` is everything drawn on the map that could stand at the water's edge: the ones with water at
   * their feet get a reflection.
   */
  build(water: WaterSpec | null | undefined, maskKey: string, groundKey: string, standing: readonly ReflectSource[] = []): void {
    // The kept film is not among the objects cleared on entering an area, so it is put away by hand.
    this.kept?.shader.setVisible(false);
    this.kept?.reflection?.setVisible(false);
    this.shader = null;
    this.reflection = null;
    this.base = null;
    this.water = water ?? null;
    this.maskKey = maskKey;
    if (!water || !this.webgl) return;
    if (maskKey === KEPT_MASK && this.kept && this.textureStillThere(maskKey, groundKey)) {
      this.groundKey = groundKey;
      // What stands at the lake changes (a tree felled, a building placed), so its reflections are drawn again.
      this.reflect(water, maskKey, standing);
      this.base = this.kept.base;
      this.shader = this.kept.shader.setVisible(true);
      return;
    }
    this.kept = null;
    const sheet = filmSheetSize();
    // The ground picture's own size, for reading it back: it is a map's size at two px to a map unit.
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
      // How much of the painted deep water is lifted toward the shallows: the Homestead's lake is half deep.
      soften: { type: "1f", value: maskKey === KEPT_MASK ? LAKE_SOFTEN : RIVER_SOFTEN },
      groundSize: { type: "2f", value: ground },
      clock: { type: "1f", value: 0 },
      still: { type: "1f", value: 0 },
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
   * Draws the mirror images into a picture the size of the mask, for the shader to lay over the water: each
   * standing thing with water at its feet, flipped about its feet and tinted. The shader only shows it where
   * there is water, so a flipped tree falling on the bank is simply not seen.
   */
  private reflect(water: WaterSpec, maskKey: string, standing: readonly ReflectSource[]): void {
    const key = `${maskKey}:reflect`;
    const width = water.w * REFLECT_PX;
    const height = water.h * REFLECT_PX;
    let target = this.scene.textures.exists(key) ? (this.scene.textures.get(key) as Phaser.Textures.DynamicTexture) : null;
    if (!target) target = this.scene.textures.addDynamicTexture(key, width, height);
    if (!target) return;
    target.clear();
    const wet = this.waterProbe(maskKey, water);
    if (!wet) return;
    for (const item of standing) {
      if (!REFLECT_PROBES.some((dy) => wet(item.x + 0, item.foot + dy, item))) continue;
      const frame = this.scene.textures.getFrame(item.texture, item.frame);
      if (!frame) continue;
      target.stamp(item.texture, item.frame, (item.x - water.x) * REFLECT_PX, (mirrorAnchorY(item.y, item.foot) - water.y) * REFLECT_PX, {
        originX: 0,
        originY: 0,
        scaleX: item.scale * REFLECT_PX,
        scaleY: -item.scale * REFLECT_PX,
        alpha: REFLECT_ALPHA,
        tint: REFLECT_TINT,
      });
    }
  }

  /** Whether the mask shows water under map point (x, y) beside a picture's foot: tested at the picture's middle. */
  private waterProbe(maskKey: string, water: WaterSpec): ((x: number, y: number, item: ReflectSource) => boolean) | null {
    if (!this.scene.textures.exists(maskKey)) return null;
    const image = this.scene.textures.get(maskKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    return (x, y, item) => {
      const frame = this.scene.textures.getFrame(item.texture, item.frame);
      const middle = x + ((frame?.width ?? 0) * item.scale) / 2;
      const px = Math.floor((middle - water.x) * REFLECT_PX);
      const py = Math.floor((y - water.y) * REFLECT_PX);
      if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return false;
      return data[(py * canvas.width + px) * 4] > 127;
    };
  }

  private textureStillThere(maskKey: string, groundKey: string): boolean {
    return this.scene.textures.exists(maskKey) && this.scene.textures.exists(groundKey) && this.scene.textures.exists("water-film");
  }

  /**
   * The film flipped upward over the map's top edge, to go with the ground
   * the scene mirrors there while a cast lifts the camera past it. Without it
   * the lake beyond the edge is the bare painted picture, a band darker than
   * the water it joins.
   */
  mirror(): void {
    if (this.reflection || !this.base || !this.water) return;
    if (this.kept && this.kept.base === this.base) {
      // Flipped about the top edge: the quad hangs from -y upward, drawn upside down.
      this.kept.reflection ??= this.quad(this.base, this.water, -this.water.y).setScale(1, -1).setDepth(WATER_FILM_DEPTH);
      this.reflection = this.kept.reflection.setVisible(true);
      return;
    }
    this.reflection = this.keep(this.quad(this.base, this.water, -this.water.y).setScale(1, -1).setDepth(WATER_FILM_DEPTH));
  }

  private quad(base: Phaser.Display.BaseShader, water: WaterSpec, y: number): Phaser.GameObjects.Shader {
    return this.scene.add
      .shader(base, water.x, y, water.w, water.h, [this.maskKey, "water-film", this.groundKey, `${this.maskKey}:reflect`], {
        minFilter: "nearest",
        magFilter: "nearest",
        wrapS: "clamp_to_edge",
        wrapT: "clamp_to_edge",
      })
      .setOrigin(0, 0);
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
    vec4 mirrored = texture2D(iChannel3, vec2((px.x + shake + 0.5) / maskSize.x, 1.0 - (px.y + 0.5) / maskSize.y));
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
