/**
 * Where the hoe may break a bed on the Far Field.
 *
 * Beds live on ONE soil grid (./hoeable.ts), laid over the Homestead's map. The Far Field gets its own stretch of
 * that same grid: Far Field map tile (fx, fy) is tile (FAR_FIELD_MAP_X + fx, fy) of the same plane, a long way
 * past the Homestead's right edge, so the two never touch and no bed has two names. Everything that stores,
 * waters or grows a bed works on the plane and needs no idea which map it is drawn on.
 *
 * A square is hoeable when it is inside the treeline and nothing the map owns stands on it: the map's own walls,
 * trees and rocks, and the way in from the bridge. What the player has put there (a building) is the server's
 * to check at the time, because it changes.
 *
 * Pure: the server and the scene both import this.
 */

import { EMPIRE_MAP } from "./empire-buildings";

/** Map-tile column of the plane where the Far Field's left edge sits. The Homestead is 64 tiles wide. */
export const FAR_FIELD_MAP_X = 128;

export const FAR_FIELD_WIDTH = EMPIRE_MAP.width;
export const FAR_FIELD_HEIGHT = EMPIRE_MAP.height;

/** Whether a tile of the plane is a Far Field tile at all, hoeable or not. */
export function isFarFieldPlaneTile(mx: number, my: number): boolean {
  return mx >= FAR_FIELD_MAP_X && mx < FAR_FIELD_MAP_X + FAR_FIELD_WIDTH && my >= 0 && my < FAR_FIELD_HEIGHT;
}

/** Whether the hoe may break a bed on this Far Field tile (its own column and row, from the map's top left). */
export function isFarFieldHoeable(fx: number, fy: number): boolean {
  if (fx < 0 || fy < 0 || fx >= FAR_FIELD_WIDTH || fy >= FAR_FIELD_HEIGHT) return false;
  // The outermost ring is the treeline, the same call the Homestead makes.
  if (fx === 0 || fy === 0 || fx === FAR_FIELD_WIDTH - 1 || fy === FAR_FIELD_HEIGHT - 1) return false;
  const key = `${fx},${fy}`;
  return !EMPIRE_MAP.blocked.has(key) && !EMPIRE_MAP.keepClear.has(key);
}
