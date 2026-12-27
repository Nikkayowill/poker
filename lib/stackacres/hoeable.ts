/**
 * Where the hoe may break a bed. The server checks a bed against this too, so the tapped square is never trusted.
 * Every soil tile sits on exactly one map tile, `SOIL_TO_MAP` away.
 */

import { FAR_FIELD_MAP_X, isFarFieldHoeable } from "./far-field-ground";
import { HOMESTEAD_HOEABLE_ROWS, HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH, HOMESTEAD_WILD_ROWS } from "./homestead-ground";
import { SOIL_TILE } from "./soil";
import { CROP_FIELD_BEDS } from "./world";

export const FIELD_MAP_TILE = { tx: 16, ty: 6 } as const;

export const SOIL_TO_MAP = {
  tx: FIELD_MAP_TILE.tx - CROP_FIELD_BEDS.x / SOIL_TILE,
  ty: FIELD_MAP_TILE.ty - CROP_FIELD_BEDS.y / SOIL_TILE,
} as const;

/**
 * Whether the hoe may break a bed on this map tile of the shared plane: a Homestead tile, or, from
 * `FAR_FIELD_MAP_X` across, a Far Field tile (./far-field-ground.ts).
 */
export function isHoeableMapTile(mx: number, my: number): boolean {
  if (mx >= FAR_FIELD_MAP_X) return isFarFieldHoeable(mx - FAR_FIELD_MAP_X, my);
  if (mx < 0 || my < 0 || mx >= HOMESTEAD_MAP_WIDTH || my >= HOMESTEAD_MAP_HEIGHT) return false;
  return HOMESTEAD_HOEABLE_ROWS[my]?.[mx] === "1";
}

export function isWildMapTile(mx: number, my: number): boolean {
  if (mx < 0 || my < 0 || mx >= HOMESTEAD_MAP_WIDTH || my >= HOMESTEAD_MAP_HEIGHT) return false;
  return HOMESTEAD_WILD_ROWS[my]?.[mx] === "1";
}

export function isWildSoilTile(tx: number, ty: number): boolean {
  const { mx, my } = soilToMapTile(tx, ty);
  return isWildMapTile(mx, my);
}

export function farFieldBedKeys(soil: readonly { tx: number; ty: number }[]): Set<string> {
  const keys = new Set<string>();
  for (const { tx, ty } of soil) {
    const { mx, my } = soilToMapTile(tx, ty);
    if (mx >= FAR_FIELD_MAP_X) keys.add(`${mx - FAR_FIELD_MAP_X},${my}`);
  }
  return keys;
}

export function isHomesteadHoeableMapTile(mx: number, my: number): boolean {
  return mx < FAR_FIELD_MAP_X && isHoeableMapTile(mx, my);
}

export function soilTileArea(tx: number, ty: number): "homestead" | "empire" {
  return soilToMapTile(tx, ty).mx >= FAR_FIELD_MAP_X ? "empire" : "homestead";
}

export function soilToMapTile(tx: number, ty: number): { mx: number; my: number } {
  return { mx: tx + SOIL_TO_MAP.tx, my: ty + SOIL_TO_MAP.ty };
}

export function mapToSoilTile(mx: number, my: number): { tx: number; ty: number } {
  return { tx: mx - SOIL_TO_MAP.tx, ty: my - SOIL_TO_MAP.ty };
}

export function isHoeableSoilTile(tx: number, ty: number): boolean {
  const { mx, my } = soilToMapTile(tx, ty);
  return isHoeableMapTile(mx, my);
}
