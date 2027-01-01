/**
 * Free colours. A colour the player picks is not one of LPC's ramps, so the baker builds a ramp for
 * it: the pick is the ramp's swatch tone and the other tones sit where LPC's own ramps put theirs
 * relative to it, in OKLab lightness and chroma. The profile (per tone: lightness and chroma shares)
 * is measured off the palette by art/stackacres-td/lpc/wardrobe.py and shipped in bake.json.
 */

export type Rgb = readonly [number, number, number];

export interface TintProfile {
  /** The tone the picked colour becomes. */
  readonly anchor: number;
  /** Below the anchor: a share of its lightness. Above it: a share of the headroom to white. */
  readonly light: readonly number[];
  /** A share of the anchor's chroma. */
  readonly chroma: readonly number[];
}

const HEX = /^#[0-9a-f]{6}$/;

export function isHexColour(value: unknown): value is string {
  return typeof value === "string" && HEX.test(value);
}

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (x: number) => {
  const v = Math.min(1, Math.max(0, x));
  return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
};

function toOklab([r, g, b]: Rgb): [number, number, number] {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Linear sRGB of an OKLab colour, or null when it falls outside the gamut. */
function inGamut(L: number, a: number, b: number): [number, number, number] | null {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb: [number, number, number] = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return rgb.every((v) => v >= -0.001 && v <= 1.001) ? rgb : null;
}

/**
 * The ramp for a picked colour: one tone per tone of the palette's ramps, darkest first, with
 * the pick itself at the anchor. Deterministic, so the same pick always bakes the same sheet.
 */
export function tintRamp(profile: TintProfile, hex: string): Rgb[] {
  const pick = hexToRgb(hex);
  const [L, a0, b0] = toOklab(pick);
  const chroma = Math.hypot(a0, b0);
  const hue = Math.atan2(b0, a0);
  return profile.light.map((share, i) => {
    if (i === profile.anchor) return pick;
    const lightness = i < profile.anchor ? L * share : L + (1 - L) * share;
    let c = chroma * profile.chroma[i];
    for (let step = 0; step < 40; step++) {
      const rgb = inGamut(lightness, c * Math.cos(hue), c * Math.sin(hue));
      if (rgb) return [fromLinear(rgb[0]), fromLinear(rgb[1]), fromLinear(rgb[2])] as const;
      c *= 0.93;
    }
    return [fromLinear(lightness ** 3), fromLinear(lightness ** 3), fromLinear(lightness ** 3)] as const;
  });
}
