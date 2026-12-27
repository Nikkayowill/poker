/** Where the live game's world coordinates land on the top-down maps. */

import { FAR_FIELD_MAP_X } from "@/lib/stackacres/far-field-ground";
import { SOIL_TO_MAP, isHoeableSoilTile, soilTileArea } from "@/lib/stackacres/hoeable";
import { SOIL_TILE } from "@/lib/stackacres/soil";
import type { WorldPoint } from "@/lib/stackacres/world";

export type TopdownArea =
  | "homestead"
  | "barn"
  | "workshop"
  | "farmhouse"
  | "empire"
  | "grocery"
  | "gym"
  | "postoffice"
  | "elevator"
  | "generalstore"
  | "salebarn"
  | "lounge"
  | "restaurant"
  | "city"
  | "roadside"
  | "thicket";

const SOIL_OFFSET = { x: SOIL_TO_MAP.tx * SOIL_TILE, y: SOIL_TO_MAP.ty * SOIL_TILE } as const;
export const HOMESTEAD_DOCK = { x: 384, y: 80, width: 32, height: 112 } as const;
export const HOMESTEAD_DOCK_END = {
  x: HOMESTEAD_DOCK.x + HOMESTEAD_DOCK.width / 2,
  y: HOMESTEAD_DOCK.y + 16,
} as const;

const FAR_FIELD_OFFSET_X = FAR_FIELD_MAP_X * SOIL_TILE;

type BedArea = "homestead" | "empire";

export function soilWorldToMap(world: WorldPoint, area: BedArea = "homestead"): { x: number; y: number } {
  const x = world.x + SOIL_OFFSET.x - (area === "empire" ? FAR_FIELD_OFFSET_X : 0);
  return { x, y: world.y + SOIL_OFFSET.y };
}

export function mapToSoilWorld(map: { x: number; y: number }, area: BedArea = "homestead"): WorldPoint {
  return { x: map.x - SOIL_OFFSET.x + (area === "empire" ? FAR_FIELD_OFFSET_X : 0), y: map.y - SOIL_OFFSET.y };
}

export function soilTileToMap(tx: number, ty: number, area: BedArea = "homestead"): { x: number; y: number } {
  return soilWorldToMap({ x: tx * SOIL_TILE, y: ty * SOIL_TILE }, area);
}

export function soilTileOnArea(tx: number, ty: number, area: TopdownArea): boolean {
  return (area === "homestead" || area === "empire") && soilTileArea(tx, ty) === area;
}

export function isBedSquare(tx: number, ty: number): boolean {
  return isHoeableSoilTile(tx, ty);
}
