/**
 * The pixel operations the farmer's sheet is made with, each one integer-exact with the Pillow call
 * art/stackacres-td/limezu/characters.py makes, so a baked sheet uses the same source pixels.
 */

/** Straight (not premultiplied) RGBA, row-major. */
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export function blankImage(width: number, height: number): RgbaImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

/**
 * Pillow's `Image.alpha_composite(src, dest)` for a region of `src`: the rectangle (sx, sy, sw, sh)
 * of `src` drawn over `dst` with its corner at (dx, dy). Off-canvas pixels are dropped, as Pillow's
 * crop-composite-paste drops them. Integer maths from libImaging/AlphaComposite.c.
 */
export function compositeOver(
  dst: RgbaImage,
  src: RgbaImage,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
): void {
  const d = dst.data;
  const s = src.data;
  const x0 = Math.max(0, -dx);
  const y0 = Math.max(0, -dy);
  const x1 = Math.min(sw, dst.width - dx);
  const y1 = Math.min(sh, dst.height - dy);
  for (let y = y0; y < y1; y++) {
    let si = ((sy + y) * src.width + sx + x0) * 4;
    let di = ((dy + y) * dst.width + dx + x0) * 4;
    for (let x = x0; x < x1; x++, si += 4, di += 4) {
      const sa = s[si + 3];
      if (sa === 0) continue;
      const da = d[di + 3];
      const blend = da * (255 - sa);
      const outa255 = sa * 255 + blend;
      const coef1 = Math.floor((sa * 255 * 255 * 128) / outa255);
      const coef2 = 255 * 128 - coef1;
      for (let c = 0; c < 3; c++) {
        const tmp = s[si + c] * coef1 + d[di + c] * coef2 + (0x80 << 7);
        d[di + c] = (((tmp >> 8) + tmp) >> 8) >> 7;
      }
      const a = outa255 + 0x80;
      d[di + 3] = ((a >> 8) + a) >> 8;
    }
  }
}
