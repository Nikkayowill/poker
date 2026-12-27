/**
 * The water a fight happens in, painted pixel by pixel onto small canvases when the
 * fight opens (./fishing-gauge-scene.ts scales them up by a whole number, so they sit
 * on the same pixel grid as the sprites from art/stackacres-td/fishing/).
 *
 * Painted here rather than shipped as a picture because it has to fit any screen, and
 * because each water has three lights: day, the gold of early morning and evening, and night.
 */
import type { FishingWater } from "@/lib/stackacres/fishing";

export type WaterLight = "day" | "gold" | "night";

export function waterLight(hour: number): WaterLight {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 19 || h < 5) return "night";
  if (h >= 17 || h < 7.5) return "gold";
  return "day";
}

type Rgb = readonly [number, number, number];

export interface WaterPalette {
  /** Horizon last. */
  readonly sky: readonly string[];
  /** The far bank, back layer then front. */
  readonly shore: readonly [string, string];
  /** Just under the surface first, the deep last. */
  readonly water: readonly string[];
  readonly foam: number;
  readonly under: number;
  readonly shaft: number;
  readonly shaftAlpha: number;
  readonly ridgeFar: number;
  readonly ridgeNear: number;
  /** Multiplied over the scenery: far things take on more of the water. */
  readonly backTint: number;
  readonly frontTint: number;
  /** The dark weeds right in front of the lens. */
  readonly lensTint: number;
  readonly caustic: number;
}

const PALETTES: Readonly<Record<FishingWater, Readonly<Record<WaterLight, WaterPalette>>>> = {
  lake: {
    day: {
      sky: ["#7cc4e6", "#a6dcec", "#dff3ea"], shore: ["#7fb3a2", "#3f7f5c"],
      water: ["#6fd0c0", "#3faeb0", "#24889d", "#186a8a", "#124f73", "#0e3b5c"],
      foam: 0xf2fffa, under: 0x9fe8d6, shaft: 0xe9fff0, shaftAlpha: 0.2, ridgeFar: 0x20748f, ridgeNear: 0x155a77,
      backTint: 0x8fc0c4, frontTint: 0xffffff, lensTint: 0x123a4c, caustic: 0xd8fff0,
    },
    gold: {
      sky: ["#6d86c4", "#e79a86", "#ffd794"], shore: ["#9a7c92", "#4f4a62"],
      water: ["#f0b98a", "#b58f8c", "#5f8296", "#33688a", "#214c74", "#17365a"],
      foam: 0xfff0cf, under: 0xffd3a0, shaft: 0xffe2a8, shaftAlpha: 0.24, ridgeFar: 0x4a7490, ridgeNear: 0x2b567a,
      backTint: 0xb0a8b8, frontTint: 0xffe9cc, lensTint: 0x1c2c4a, caustic: 0xffe6b8,
    },
    night: {
      sky: ["#0c1433", "#172452", "#2c3f77"], shore: ["#1c2a56", "#101b3c"],
      water: ["#3a6fa0", "#24517f", "#183b68", "#112a54", "#0c1e42", "#081532"],
      foam: 0xcfe2ff, under: 0x7fb0e0, shaft: 0xb8d4ff, shaftAlpha: 0.15, ridgeFar: 0x1c4270, ridgeNear: 0x122e58,
      backTint: 0x5878a8, frontTint: 0x98acd4, lensTint: 0x071230, caustic: 0xa8ccff,
    },
  },
  harbour: {
    day: {
      sky: ["#69b8ea", "#9ad5f2", "#e2f2f2"], shore: ["#8fb2c4", "#54788f"],
      water: ["#62cfe0", "#2fa3cf", "#1d7fb8", "#165f9c", "#124680", "#0e3264"],
      foam: 0xf6ffff, under: 0xa4ecf6, shaft: 0xe6fbff, shaftAlpha: 0.2, ridgeFar: 0x1c6da4, ridgeNear: 0x145488,
      backTint: 0x8cb8d8, frontTint: 0xffffff, lensTint: 0x0f3158, caustic: 0xdcf8ff,
    },
    gold: {
      sky: ["#7a6fb8", "#f08f7c", "#ffcf8a"], shore: ["#8d6b8c", "#4a3f62"],
      water: ["#f3ab84", "#b67f8f", "#626f9c", "#3a5790", "#263f7a", "#1a2c60"],
      foam: 0xffeccb, under: 0xffc898, shaft: 0xffd8a0, shaftAlpha: 0.24, ridgeFar: 0x4c6498, ridgeNear: 0x304a80,
      backTint: 0xb09cc0, frontTint: 0xffe4c8, lensTint: 0x1c2450, caustic: 0xffdcb0,
    },
    night: {
      sky: ["#0a0f2c", "#141d49", "#2a2f6a"], shore: ["#1a2450", "#0d1536"],
      water: ["#2f6aa6", "#1f4c86", "#16376e", "#10285a", "#0b1c48", "#071337"],
      foam: 0xd4e4ff, under: 0x7aaae6, shaft: 0xffd9a0, shaftAlpha: 0.13, ridgeFar: 0x1a3f78, ridgeNear: 0x112c60,
      backTint: 0x5474b0, frontTint: 0x98a8d8, lensTint: 0x060f2e, caustic: 0xa0c4ff,
    },
  },
};

export function waterPalette(water: FishingWater, light: WaterLight): WaterPalette {
  return PALETTES[water][light];
}

const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
const bayer = (x: number, y: number): number => BAYER[(y & 3) * 4 + (x & 3)];

/** `steps` flat bands between each pair of stops, their edges dithered: a pixel-art gradient. */
function bands(stops: readonly string[], steps: number): Rgb[] {
  const colours = stops.map(rgb);
  const out: Rgb[] = [];
  for (let i = 0; i < colours.length - 1; i += 1) {
    for (let s = 0; s < steps; s += 1) {
      const k = s / steps;
      out.push([0, 1, 2].map((c) => Math.round(colours[i][c] + (colours[i + 1][c] - colours[i][c]) * k)) as unknown as Rgb);
    }
  }
  out.push(colours[colours.length - 1]);
  return out;
}

function eachPixel(ctx: CanvasRenderingContext2D, w: number, h: number, colour: (x: number, y: number) => readonly [number, number, number, number]): void {
  const image = ctx.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 4) {
      const [r, g, b, a] = colour(x, y);
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = a;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** The water itself: lit from above and a little brighter where the light comes in, on the right. */
export function paintDepths(ctx: CanvasRenderingContext2D, w: number, h: number, palette: WaterPalette): void {
  const ramp = bands(palette.water, 3);
  eachPixel(ctx, w, h, (x, y) => {
    const across = (x / w - 0.62) * 1.5;
    const depth = (y / h) ** 0.85 + across * across * 0.1;
    const at = Math.min(ramp.length - 1.001, Math.max(0, depth * (ramp.length - 1)));
    const [r, g, b] = ramp[Math.floor(at) + (at % 1 > bayer(x, y) * 0.7 + 0.15 ? 1 : 0)];
    return [r, g, b, 255];
  });
}

/** Sky over the far bank: trees across the lake, or rooftops across the harbour. */
export function paintSky(ctx: CanvasRenderingContext2D, w: number, h: number, palette: WaterPalette, water: FishingWater, light: WaterLight): void {
  const ramp = bands(palette.sky, 3);
  eachPixel(ctx, w, h, (x, y) => {
    const at = Math.min(ramp.length - 1.001, (y / h) * (ramp.length - 1));
    const [r, g, b] = ramp[Math.floor(at) + (at % 1 > bayer(x, y) * 0.7 + 0.15 ? 1 : 0)];
    return [r, g, b, 255];
  });
  if (light === "night") {
    ctx.fillStyle = "#dfe8ff";
    for (let i = 0; i < w / 14; i += 1) ctx.fillRect((i * 53) % w, (i * 17) % Math.max(4, h - 14), 1, 1);
  }
  palette.shore.forEach((colour, layer) => {
    ctx.fillStyle = colour;
    if (water === "lake") {
      for (let x = 0; x < w; x += 1) {
        const crown = Math.abs(Math.sin(x * (0.19 + layer * 0.07) + layer * 2)) * 3 + Math.abs(Math.sin(x * 0.047 + layer)) * 5;
        const top = Math.round(h - (layer === 0 ? 7 : 2) - crown);
        ctx.fillRect(x, top, 1, h - top);
      }
      return;
    }
    let x = -((layer * 7) % 11);
    for (let i = 0; x < w; i += 1) {
      const wide = 7 + ((i * 7 + layer * 5) % 9);
      const tall = (layer === 0 ? 9 : 3) + ((i * 5 + layer * 3) % 9);
      ctx.fillStyle = colour;
      ctx.fillRect(x, h - tall, wide, tall);
      if (light !== "day" && tall > 5) {
        ctx.fillStyle = "#ffd27a";
        for (let wx = x + 2; wx < x + wide - 1; wx += 3) if ((wx * 7 + i) % 5 < 2) ctx.fillRect(wx, h - tall + 2, 1, 1);
      }
      x += wide + ((i + layer) % 3 === 0 ? 3 : 0);
    }
  });
}

/** One shaft of light, white, leaning left as it falls and breaking up on the way down. */
export function paintShaft(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const lean = w * 0.55;
  eachPixel(ctx, w, h, (x, y) => {
    const k = y / h;
    const left = lean * (1 - k);
    const wide = (w - lean) * (0.45 + 0.55 * k);
    const inside = (x - left) / wide;
    if (inside < 0 || inside > 1) return [255, 255, 255, 0];
    const strength = Math.sin(inside * Math.PI) ** 0.7 * (1 - k) ** 1.2;
    const step = Math.floor(strength * 5 + bayer(x, y) * 0.9) / 5;
    return [255, 255, 255, Math.round(255 * Math.min(1, step))];
  });
}

/** The dark round the edge of the glass, dithered in three steps. */
export function paintVignette(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  eachPixel(ctx, w, h, (x, y) => {
    const dx = (x / w - 0.5) * 2;
    const dy = (y / h - 0.42) * 1.6;
    const edge = Math.max(0, Math.hypot(dx * 0.95, dy) - 0.82) * 2.2;
    const step = Math.floor(Math.min(1, edge) * 4 + bayer(x, y) * 0.95) / 4;
    return [4, 14, 38, Math.round(120 * Math.min(1, step))];
  });
}
