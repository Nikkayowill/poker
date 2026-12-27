/** Where the live game's world coordinates land on the top-down maps. */

import { FAR_FIELD_MAP_X } from "@/lib/stackacres/far-field-ground";
import { SOIL_TO_MAP, isHoeableSoilTile, soilTileArea } from "@/lib/stackacres/hoeable";
import { SOIL_TILE } from "@/lib/stackacres/soil";
import { FISHING_SPOT } from "@/lib/stackacres/water";
import { CROP_FIELD_BEDS, penFeedSpot, type WorldPoint } from "@/lib/stackacres/world";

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

export interface MapPoint {
  area: TopdownArea;
  x: number;
  y: number;
}

const SOIL_OFFSET = { x: SOIL_TO_MAP.tx * SOIL_TILE, y: SOIL_TO_MAP.ty * SOIL_TILE } as const;

export const HOMESTEAD_TROUGH = { x: 640, y: 464 } as const;
export const HOMESTEAD_DOCK = { x: 384, y: 80, width: 32, height: 112 } as const;
export const HOMESTEAD_DOCK_END = {
  x: HOMESTEAD_DOCK.x + HOMESTEAD_DOCK.width / 2,
  y: HOMESTEAD_DOCK.y + 16,
} as const;

export function inCropField(world: WorldPoint): boolean {
  return (
    world.x >= CROP_FIELD_BEDS.x &&
    world.y >= CROP_FIELD_BEDS.y &&
    world.x < CROP_FIELD_BEDS.x + CROP_FIELD_BEDS.width &&
    world.y < CROP_FIELD_BEDS.y + CROP_FIELD_BEDS.height
  );
}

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

export function worldToMap(world: WorldPoint): MapPoint | null {
  const trough = penFeedSpot("henhaven");
  if (world.x === trough.x && world.y === trough.y) return { area: "homestead", ...HOMESTEAD_TROUGH };
  if (world.x === FISHING_SPOT.x && world.y === FISHING_SPOT.y) return { area: "homestead", ...HOMESTEAD_DOCK_END };
  const tx = Math.floor(world.x / SOIL_TILE);
  const ty = Math.floor(world.y / SOIL_TILE);
  if (isBedSquare(tx, ty)) {
    const area = soilTileArea(tx, ty);
    return { area, ...soilWorldToMap(world, area) };
  }
  if (inCropField(world)) return { area: "homestead", ...soilWorldToMap(world) };
  return null;
}
