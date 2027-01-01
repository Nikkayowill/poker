import farmerAtlas from "@/public/stackacres-td/characters/farmer.json";
import frameMap from "@/public/stackacres-td/wardrobe/lpc/frame-map.json";
import { blankImage, type RgbaImage } from "./bake-pixels";

const CELL = 80;
const DRAW_SIZE = 48;
// Align the LPC feet (24, 44) to the shared game atlas anchor (40, 56).
const LEFT = 16;
const TOP = 12;

export function farmerCell(sheet: RgbaImage, nativeFrame: number): RgbaImage {
  const frame = blankImage(CELL, CELL);
  const sourceX = (nativeFrame % 4) * DRAW_SIZE;
  const sourceY = Math.floor(nativeFrame / 4) * DRAW_SIZE;
  for (let y = 0; y < DRAW_SIZE; y++) {
    const at = ((sourceY + y) * sheet.width + sourceX) * 4;
    const dest = ((TOP + y) * CELL + LEFT) * 4;
    frame.data.set(sheet.data.subarray(at, at + DRAW_SIZE * 4), dest);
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

/** The end of each painted pole, relative to the world position of the farmer's feet. */
export function rodTips(native: RgbaImage): Record<string, { x: number; y: number }> {
  const tips: Record<string, { x: number; y: number }> = {};
  // The last fish_down cell is the first forward stroke in the native rod row.
  const forward = frameMap[farmerAtlas.meta.frameTags.find(tag => tag.name === "fish_down")!.to];
  for (const tag of farmerAtlas.meta.frameTags) {
    if (!/^(fish|throw|wait|pull|caught)_(up|down|left|right)$/.test(tag.name)) continue;
    for (let frame = tag.from; frame <= tag.to; frame++) {
      const cell = farmerCell(native, frameMap[frame]);
      // Facing the camera the tip curls back down. The top of the bend
      // is farther from the feet than the eyelet at the right-hand end.
      const curled = tag.name.endsWith("_down") && frameMap[frame] >= forward;
      let reach = -1;
      for (let y = TOP; y < TOP + DRAW_SIZE; y++) {
        for (let x = LEFT; x < LEFT + DRAW_SIZE; x++) {
          if (!cell.data[(y * CELL + x) * 4 + 3]) continue;
          const length = curled ? x * CELL + y : (x - 40) ** 2 + (y - 50) ** 2;
          if (length <= reach) continue;
          reach = length;
          tips[frame] = { x: x - 40, y: y - 56 };
        }
      }
    }
  }
  return tips;
}
