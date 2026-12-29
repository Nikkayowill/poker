/** Where the Crop Fields' overgrowth stands: the wild land south and east of the Homestead yard. */

import { dealLandObstacles, type LandObstaclePlacement } from "@/lib/stackacres-td/land-obstacles";
import { tileKey } from "@/lib/stackacres-td/movement";
import { isHoeableMapTile, isWildMapTile, soilToMapTile } from "./hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "./homestead-ground";
import { CROP_FIELD_DEAL_ROWS } from "./crop-field-deal";
import { KITCHEN_GARDEN_WEEDS, WILD_LAND_OBSTACLES } from "./land-clearing";
import { farFieldObstacleOnMapTile } from "./far-field-obstacles";
import { FAR_FIELD_MAP_X } from "./far-field-ground";

const MAP_TILE = 16;
const START = { tx: 29, ty: 25 } as const;
const SEED = 0x5eed_f1e1d;

let dealt: readonly LandObstaclePlacement[] | null = null;

export function cropFieldObstaclePlacements(): readonly LandObstaclePlacement[] {
  if (dealt) return dealt;
  const blocked = new Set<string>();
  const eligible = new Set<string>();
  for (let my = 0; my < HOMESTEAD_MAP_HEIGHT; my += 1) {
    for (let mx = 0; mx < HOMESTEAD_MAP_WIDTH; mx += 1) {
      if (CROP_FIELD_DEAL_ROWS[my]?.[mx] !== "1") blocked.add(tileKey(mx, my));
      else if (isWildMapTile(mx, my) && isHoeableMapTile(mx, my)) eligible.add(tileKey(mx, my));
    }
  }
  dealt = dealLandObstacles(
    WILD_LAND_OBSTACLES,
    {
      width: HOMESTEAD_MAP_WIDTH,
      height: HOMESTEAD_MAP_HEIGHT,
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

export function cropFieldObstacleOnMapTile(mx: number, my: number): LandObstaclePlacement | null {
  const atTile = (p: LandObstaclePlacement) => p.tx === mx && p.ty === my;
  return kitchenGardenWeedPlacements.find(atTile) ?? cropFieldObstaclePlacements().find(atTile) ?? null;
}

export function cropFieldObstacleKeys(cleared: ReadonlySet<string>): Set<string> {
  return new Set(
    [...kitchenGardenWeedPlacements, ...cropFieldObstaclePlacements()]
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

let byId: ReadonlyMap<string, LandObstaclePlacement> | null = null;

/** The kitchen-garden weed or Crop Field obstacle with this id. The garden's weeds win a shared id, as in a search
 *  of the garden first. Indexed once: the map asks for every land prop each time it redraws its gates. */
export function landObstaclePlacementById(id: string): LandObstaclePlacement | undefined {
  if (!byId) {
    const index = new Map<string, LandObstaclePlacement>();
    for (const placement of cropFieldObstaclePlacements()) index.set(placement.id, placement);
    // Later sets win, so the garden goes last. Reversed to keep the first of two garden weeds with one id.
    for (const placement of [...kitchenGardenWeedPlacements].reverse()) index.set(placement.id, placement);
    byId = index;
  }
  return byId.get(id);
}
