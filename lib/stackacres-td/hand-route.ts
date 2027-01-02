import { mapForArea } from "../stackacres/empire-buildings";
import { soilToMapTile } from "../stackacres/hoeable";
import type { SoilTile } from "../stackacres/soil";
import type { Grid, Point } from "./movement";

// The farmhouse porch, also the farmer's arrival square in homestead/area.json.
const { spawn, tile } = mapForArea("homestead");
export const HAND_HOME = { x: (spawn.tx + 0.5) * tile, y: (spawn.ty + 0.5) * tile };

/** One flood per layout, regardless of the number of beds. Diagonals in movement.ts
 * require both side squares open, so cardinal steps reach the same component. */
export function handBeds(grid: Grid, beds: readonly SoilTile[]) {
  const { width, height, tile, blocked } = grid;
  const seen = new Uint8Array(width * height);
  for (const key of blocked) {
    const [x, y] = key.split(",").map(Number);
    if (x >= 0 && y >= 0 && x < width && y < height) seen[y * width + x] = 1;
  }
  const queue = new Int32Array(width * height);
  let tail = 0;
  function visit(i: number) {
    if (seen[i] !== 0) return;
    seen[i] = 2;
    queue[tail++] = i;
  }
  visit(Math.floor(HAND_HOME.y / tile) * width + Math.floor(HAND_HOME.x / tile));
  for (let head = 0; head < tail; head++) {
    const i = queue[head];
    if (i % width !== 0) visit(i - 1);
    if (i % width !== width - 1) visit(i + 1);
    visit(i - width);
    visit(i + width);
  }
  const spots = new Map<number, { x: number; y: number }>();
  for (const bed of beds) {
    const { mx, my } = soilToMapTile(bed.tx, bed.ty);
    if (mx < 0 || mx >= width || my < 0 || my >= height || seen[my * width + mx] !== 2) continue;
    spots.set(bed.order, { x: (mx + 0.5) * tile, y: (my + 0.5) * tile });
  }
  return {
    spots,
    contains: ({ x, y }: Point) => {
      // A column off either edge would otherwise read a square on the row above or below.
      const tx = Math.floor(x / tile);
      return tx >= 0 && tx < width && seen[Math.floor(y / tile) * width + tx] === 2;
    },
  };
}
