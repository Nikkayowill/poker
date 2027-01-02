/** Where the Crop Fields' overgrowth stands: the wild land south and east of the Homestead yard. */

import { dealLandObstacles, type LandObstaclePlacement } from "@/lib/stackacres-td/land-obstacles";
import { tileKey } from "@/lib/stackacres-td/movement";
import { isHoeableMapTile, isWildMapTile, soilToMapTile } from "./hoeable";
import { CROP_FIELD_DEAL_ROWS } from "./crop-field-deal";
import { KITCHEN_GARDEN_WEEDS, WILD_LAND_OBSTACLES, YARD_DEBRIS } from "./land-clearing";
import { farFieldObstacleOnMapTile } from "./far-field-obstacles";
import { FAR_FIELD_MAP_X } from "./far-field-ground";

const MAP_TILE = 16;
const START = { tx: 29, ty: 25 } as const;
const SEED = 0x5eed_f1e1d;
// The original Crop Fields deal is frozen at the old map size so an existing farm's
// obstacle ids never move when the Homestead gains its owned design extension.
const LEGACY_MAP_WIDTH = 64;
const LEGACY_MAP_HEIGHT = 52;

let dealt: readonly LandObstaclePlacement[] | null = null;

export function cropFieldObstaclePlacements(): readonly LandObstaclePlacement[] {
  if (dealt) return dealt;
  const blocked = new Set<string>();
  const eligible = new Set<string>();
  for (let my = 0; my < LEGACY_MAP_HEIGHT; my += 1) {
    for (let mx = 0; mx < LEGACY_MAP_WIDTH; mx += 1) {
      if (CROP_FIELD_DEAL_ROWS[my]?.[mx] !== "1") blocked.add(tileKey(mx, my));
      else if (isWildMapTile(mx, my) && isHoeableMapTile(mx, my)) eligible.add(tileKey(mx, my));
    }
  }
  dealt = dealLandObstacles(
    WILD_LAND_OBSTACLES,
    {
      width: LEGACY_MAP_WIDTH,
      height: LEGACY_MAP_HEIGHT,
      tile: MAP_TILE,
      blocked,
      keepClear: [],
      from: START,
      eligible,
    },
    SEED,
  );
  return dealt;
}

export const kitchenGardenWeedPlacements: readonly LandObstaclePlacement[] = KITCHEN_GARDEN_WEEDS.map(
  ({ id, tx, ty }) => ({ id, kind: "scrub", tx, ty, x: tx * MAP_TILE + MAP_TILE / 2, y: (ty + 1) * MAP_TILE }),
);

export const yardObstaclePlacements: readonly LandObstaclePlacement[] = [
  ...kitchenGardenWeedPlacements,
  ...YARD_DEBRIS.map(({ id, kind, tx, ty }) => ({ id, kind, tx, ty, x: (tx + 0.5) * MAP_TILE, y: (ty + 1) * MAP_TILE })),
];

const yardByTile = new Map(yardObstaclePlacements.map(p => [tileKey(p.tx, p.ty), p]));

let dealtByTile: Map<string, LandObstaclePlacement> | null = null;

export function cropFieldObstacleOnMapTile(mx: number, my: number): LandObstaclePlacement | null {
  // Reversed, so the first placement on a square wins as a scan from the front would.
  dealtByTile ??= new Map([...cropFieldObstaclePlacements()].reverse().map(p => [tileKey(p.tx, p.ty), p]));
  const key = tileKey(mx, my);
  return yardByTile.get(key) ?? dealtByTile.get(key) ?? null;
}

export function cropFieldObstacleKeys(cleared: ReadonlySet<string>): Set<string> {
  return new Set(
    [...yardObstaclePlacements, ...cropFieldObstaclePlacements()]
      .filter((placement) => !cleared.has(placement.id))
      .map((placement) => tileKey(placement.tx, placement.ty)),
  );
}

function cropFieldObstacleOnSoilTile(tx: number, ty: number): LandObstaclePlacement | null {
  const { mx, my } = soilToMapTile(tx, ty);
  return cropFieldObstacleOnMapTile(mx, my);
}

export function overgrownSoilTile(tx: number, ty: number, cleared: ReadonlySet<string>): boolean {
  const obstacle = cropFieldObstacleOnSoilTile(tx, ty);
  if (obstacle !== null && !cleared.has(obstacle.id)) return true;
  const { mx, my } = soilToMapTile(tx, ty);
  if (mx < FAR_FIELD_MAP_X) return false;
  const far = farFieldObstacleOnMapTile(mx - FAR_FIELD_MAP_X, my);
  return far !== null && !cleared.has(far.id);
}

export const OVERGROWN_SQUARE = "Clear that first.";
