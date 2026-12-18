/**
 * Where the hoe may break a bed on the Homestead.
 *
 * ANY GRASS, not two paddocks. The hoe used to work only inside two marked
 * patches by the house and in the Crop Fields; everywhere else a tap just
 * walked. Now a bed can go on any grass square with nothing standing on it,
 * which is a fact only the map knows -- so the map writes it down
 * (./homestead-ground.ts, generated alongside the current area exports)
 * and this reads it. The server checks a bed against this before it creates
 * one, so the tapped square is never taken on trust.
 *
 * ONE GRID. A bed is stored as a soil tile (tx, ty), and every soil tile sits
 * on exactly one Homestead map tile, `SOIL_TO_MAP` away. There used to be two
 * grids -- one for the Crop Fields, one for the paddocks, with origins chosen
 * far apart so they could never touch -- because a bed could only exist in one
 * of those two places. With a bed allowed anywhere, two grids would give the
 * same square two names. The Crop Fields' grid is the one kept, so every bed
 * already dug out there keeps its coordinates; see the migration
 * 20260923014853_stackacres_one_soil_grid.sql for the paddock beds that moved.
 *
 * Pure and renderer-free: the server imports this.
 */

import { FAR_FIELD_MAP_X, isFarFieldHoeable } from "./far-field-ground";
import { HOMESTEAD_HOEABLE_ROWS, HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH, HOMESTEAD_WALKABLE_ROWS, HOMESTEAD_WILD_ROWS } from "./homestead-ground";
import { SOIL_TILE } from "./soil";
import { CROP_FIELD_BEDS } from "./world";

/** Map tile soil tile (-16, -16), the corner of `CROP_FIELD_BEDS`, is drawn on. It only fixes
 *  where the shared grid sits: soil tile (0, 0) lands on map tile (32, 22), the middle of the map. */
export const FIELD_MAP_TILE = { tx: 16, ty: 6 } as const;

/**
 * Soil tile (tx, ty) sits on Homestead map tile (tx + SOIL_TO_MAP.tx, ty + SOIL_TO_MAP.ty).
 *
 * Derived from where the Crop Fields are drawn rather than written as a bare
 * pair of numbers, so moving the field on the map moves every bed with it.
 */
export const SOIL_TO_MAP = {
  tx: FIELD_MAP_TILE.tx - CROP_FIELD_BEDS.x / SOIL_TILE,
  ty: FIELD_MAP_TILE.ty - CROP_FIELD_BEDS.y / SOIL_TILE,
} as const;

/**
 * Whether the hoe may break a bed on this map tile of the shared plane: a Homestead tile, or, from
 * `FAR_FIELD_MAP_X` across, a Far Field tile (./far-field-ground.ts). Off both maps is never hoeable.
 */
export function isHoeableMapTile(mx: number, my: number): boolean {
  if (mx >= FAR_FIELD_MAP_X) return isFarFieldHoeable(mx - FAR_FIELD_MAP_X, my);
  if (mx < 0 || my < 0 || mx >= HOMESTEAD_MAP_WIDTH || my >= HOMESTEAD_MAP_HEIGHT) return false;
  return HOMESTEAD_HOEABLE_ROWS[my]?.[mx] === "1";
}

/** Whether this map tile is out in the wild land round the yard, where the Crop Fields' overgrowth stands. */
export function isWildMapTile(mx: number, my: number): boolean {
  if (mx < 0 || my < 0 || mx >= HOMESTEAD_MAP_WIDTH || my >= HOMESTEAD_MAP_HEIGHT) return false;
  return HOMESTEAD_WILD_ROWS[my]?.[mx] === "1";
}

/** Whether a bed on this soil tile is out in the wild land. The first one is the Crop Fields milestone. */
export function isWildSoilTile(tx: number, ty: number): boolean {
  const { mx, my } = soilToMapTile(tx, ty);
  return isWildMapTile(mx, my);
}

/** The Far Field map tiles (as "x,y" keys, from the Far Field's own top left) that beds are dug on. */
export function farFieldBedKeys(soil: readonly { tx: number; ty: number }[]): Set<string> {
  const keys = new Set<string>();
  for (const { tx, ty } of soil) {
    const { mx, my } = soilToMapTile(tx, ty);
    if (mx >= FAR_FIELD_MAP_X) keys.add(`${mx - FAR_FIELD_MAP_X},${my}`);
  }
  return keys;
}

/** Whether this tile is hoeable Homestead ground. Fences, animals and the greenhouse are Homestead things, so they
 *  ask this rather than `isHoeableMapTile`, which also answers for the Far Field. */
export function isHomesteadHoeableMapTile(mx: number, my: number): boolean {
  return mx < FAR_FIELD_MAP_X && isHoeableMapTile(mx, my);
}

/** Which map a soil tile is drawn on: the Far Field's stretch of the plane, or the Homestead. */
export function soilTileArea(tx: number, ty: number): "homestead" | "empire" {
  return soilToMapTile(tx, ty).mx >= FAR_FIELD_MAP_X ? "empire" : "homestead";
}

/** The map tile of the shared plane a soil tile is drawn on (the Homestead's own tile, or a Far Field one). */
export function soilToMapTile(tx: number, ty: number): { mx: number; my: number } {
  return { mx: tx + SOIL_TO_MAP.tx, my: ty + SOIL_TO_MAP.ty };
}

/** The soil tile a Homestead map tile holds. */
export function mapToSoilTile(mx: number, my: number): { tx: number; ty: number } {
  return { tx: mx - SOIL_TO_MAP.tx, ty: my - SOIL_TO_MAP.ty };
}

/** The dry plots drawn inside the garden and the old vegetable patch fences. */
function isOldPlotTile(mx: number, my: number): boolean {
  return (mx >= 4 && mx <= 10 && my >= 12 && my <= 18) ||
    (mx >= 22 && mx <= 27 && my >= 30 && my <= 34);
}

/** Whether a bed may be broken at this soil tile: the server's whole check. */
export function isHoeableSoilTile(tx: number, ty: number): boolean {
  const { mx, my } = soilToMapTile(tx, ty);
  return isHoeableMapTile(mx, my) ||
    (isOldPlotTile(mx, my) && HOMESTEAD_WALKABLE_ROWS[my]?.[mx] === "1");
}
