// Two chamfer passes over the painted mask. Outside the crop is unknown,
// so a river continuing off the map doesn't acquire a false bank there.
export const DEPTH_RANGE = 48;

export function shoreDepth(pixels: ArrayLike<number>, width: number, height: number, unitsPerPixel: number) {
  const distance = new Float32Array(width * height);
  for (let i = 0; i < distance.length; i++) {
    if (pixels[4 * i] > 127) distance[i] = DEPTH_RANGE / unitsPerPixel;
  }
  for (const step of [1, -1]) {
    const row = step * width;
    for (let y = 0; y < height; y++) {
      let i = step === 1 ? y * width : distance.length - 1 - y * width;
      for (let x = 0; x < width; x++, i += step) {
        if (!distance[i]) continue;
        let d = distance[i];
        if (x) d = Math.min(d, distance[i - step] + 1);
        if (y) {
          d = Math.min(d, distance[i - row] + 1);
          if (x) d = Math.min(d, distance[i - row - step] + Math.SQRT2);
          if (x + 1 < width) d = Math.min(d, distance[i - row + step] + Math.SQRT2);
        }
        distance[i] = d;
      }
    }
  }
  const rgba = new Uint8Array(distance.length * 4);
  for (let i = 0; i < distance.length; i++) {
    rgba[4 * i] = Math.round(distance[i] * unitsPerPixel * 255 / DEPTH_RANGE);
    rgba[4 * i + 3] = 255;
  }
  return rgba;
}

// The exported film is eroded one tile inside the banks. Restore only
// blue water pixels on pond tiles, leaving the painted cliffs and piers dry.
export function includeBanks(
  mask: Uint8ClampedArray, ground: Uint8ClampedArray,
  box: { x: number; y: number; w: number; h: number },
  pond: readonly (readonly number[])[], tile: number,
) {
  for (const [tx, ty] of pond) {
    const left = tx * tile - box.x;
    const top = ty * tile - box.y;
    for (let y = Math.max(0, top); y < Math.min(box.h, top + tile); y++) {
      for (let x = Math.max(0, left); x < Math.min(box.w, left + tile); x++) {
        const i = (y * box.w + x) * 4;
        const green = ground[i + 1];
        if (green > ground[i] + 30 && ground[i + 2] > green && green > 90) mask[i] = 255;
      }
    }
  }
}
