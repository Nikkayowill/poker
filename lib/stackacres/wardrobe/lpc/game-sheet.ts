import farmerAtlas from "@/public/stackacres-td/characters/farmer.json";
import frameMap from "@/public/stackacres-td/wardrobe/lpc/frame-map.json";
import { blankImage, type RgbaImage } from "./bake-pixels";
import type { BakeData } from "./bake";

const CELL = 80;
const DRAW_SIZE = 38;
const LEFT = 21;
const TOP = 21;

export function farmerCell(sheet: RgbaImage, nativeFrame: number, size = 48): RgbaImage {
  const frame = blankImage(CELL, CELL);
  const sourceX = nativeFrame % 4 * size;
  const sourceY = Math.floor(nativeFrame / 4) * size;
  for (let y = 0; y < DRAW_SIZE; y++) {
    for (let x = 0; x < DRAW_SIZE; x++) {
      const sx = sourceX + Math.floor((x + .5) * size / DRAW_SIZE);
      const sy = sourceY + Math.floor((y + .5) * size / DRAW_SIZE);
      const at = (sy * sheet.width + sx) * 4;
      const dest = ((TOP + y) * CELL + LEFT + x) * 4;
      frame.data.set(sheet.data.subarray(at, at + 4), dest);
    }
  }
  return frame;
}

/** The current Aseprite frame positions and existing action timing are shared by all looks. */
export function toGameSheet(native: RgbaImage): RgbaImage {
  const { w, h } = farmerAtlas.meta.size;
  const sheet = blankImage(w, h);
  const cells = new Map<number, RgbaImage>();
  Object.values(farmerAtlas.frames).forEach(({ frame }, index) => {
    const id = frameMap[index];
    let cell = cells.get(id);
    if (!cell) {
      cell = farmerCell(native, id);
      cells.set(id, cell);
    }
    for (let y = TOP; y < TOP + DRAW_SIZE; y++) {
      const at = (y * CELL + LEFT) * 4;
      const to = ((frame.y + y) * w + frame.x + LEFT) * 4;
      sheet.data.set(cell.data.subarray(at, at + DRAW_SIZE * 4), to);
    }
  });
  return sheet;
}

/** Narrow the feet and open a one-pixel break between torso and arm in the relaxed male poses. */
export function fitFarmer(sheet: RgbaImage, bake: BakeData, body: "male" | "female"): void {
  const pixels = new Uint32Array(sheet.data.buffer);
  const drawn = (index: number) => sheet.data[index * 4 + 3] !== 0;
  const { width } = sheet;
  const { frame: cell, columns, feet } = bake;
  let index = 0;
  for (const block of bake.program) {
    for (let i = 0; i < block.frames.length; i++, index++) {
      if (!["up", "down"].includes(block.dir) || !["walk", "idle", "stride", "hold"].includes(block.tag)) continue;
      const start = Math.floor(index / columns) * cell * width + index % columns * cell;
      const hop = block.stride ? bake.hop[i] : 0;
      const down = block.dir === "down";
      for (let row = cell - 1; body === "male" && row >= (down ? 39 : 40) + hop; row--) {
        const left = start + row * width;
        const mid = left + feet[0];
        if (drawn(mid - 1) || drawn(mid)) break;
        if (drawn(mid - 2) || drawn(mid + 1)) continue;
        pixels.copyWithin(left + 1, left, mid - 1);
        pixels.copyWithin(mid, mid + 1, left + cell);
        pixels[left] = pixels[left + cell - 1] = 0;
      }
      if (block.tag === "hold") continue;
      // Ease the shoulder line in by one pixel. Keep full cuffs and hands.
      const shoulder = (down ? 29 : 30) + hop;
      for (let row = shoulder; row < shoulder + 6; row++) {
        const mid = start + row * width + feet[0];
        for (const side of [-1, 1]) {
          const outside = mid + (side < 0 ? -9 : 8);
          if (drawn(outside) && drawn(outside - side) && drawn(outside - 2 * side)) pixels[outside] = 0;
        }
      }
      const waist = (down ? 32 : 31) + hop;
      for (let row = waist; row < waist + 5; row++) {
        const mid = start + row * width + feet[0];
        for (const side of [-1, 1]) {
          const edge = mid + (side === -1 ? -5 : 4);
          const sleeve = edge + side;
          if (!drawn(edge) || !drawn(edge - side) || !drawn(sleeve + side) || !drawn(sleeve + side * 2)) continue;
          if (!drawn(sleeve)) pixels[sleeve] = pixels[sleeve + side];
          pixels[edge] = 0;
        }
      }
      // Raise the belt by one pixel while preserving the footfall.
      for (let row = 31 + hop; row < (down ? 39 : 40) + hop; row++) {
        const at = start + row * width;
        pixels.copyWithin(at, at + width, at + width + cell);
      }
    }
  }
}

/** The end of each painted pole, relative to the world position of the farmer's feet. */
export function rodTips(native: RgbaImage): Record<string, { x: number; y: number }> {
  const tips: Record<string, { x: number; y: number }> = {};
  for (const tag of farmerAtlas.meta.frameTags) {
    if (!/^(fish|throw|wait|pull|caught)_(down|left|right)$/.test(tag.name)) continue;
    for (let frame = tag.from; frame <= tag.to; frame++) {
      const cell = farmerCell(native, frameMap[frame]);
      let reach = -1;
      for (let y = TOP; y < TOP + DRAW_SIZE; y++) {
        for (let x = LEFT; x < LEFT + DRAW_SIZE; x++) {
          if (!cell.data[(y * CELL + x) * 4 + 3]) continue;
          const length = (x - 40) ** 2 + (y - 50) ** 2;
          if (length <= reach) continue;
          reach = length;
          tips[frame] = { x: x - 40, y: y - 56 };
        }
      }
    }
  }
  return tips;
}
