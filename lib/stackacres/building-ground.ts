/** What a placed building covers, and what already stands where one is about to go. */

import { buildingTiles, isPlaced, type BuildingArea, type EmpireBuilding, type EmpireBuildingKind } from "./empire-buildings";
import { isYardDecor } from "./yard-decor";
import { unownedAcreKeys } from "./acres";
import { cropFieldObstacleKeys } from "./crop-field-obstacles";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { farFieldObstacleKeys } from "./far-field-obstacles";
import { greenhouseSquares, type GreenhouseSite } from "./greenhouse-site";
import { herdSquares, type HerdUnit } from "./herd";
import { soilToMapTile } from "./hoeable";

interface Square {
  readonly tx: number;
  readonly ty: number;
}

export const BUILDING_IN_THE_WAY = "Something you placed is in the way.";

export function builtSquares(buildings: readonly EmpireBuilding[]): Set<string> {
  const squares = new Set<string>();
  for (const building of buildings) {
    if (!isPlaced(building)) continue;
    const across = (building.area ?? "empire") === "empire" ? FAR_FIELD_MAP_X : 0;
    for (const { tx, ty } of buildingTiles(building.kind, building.tx, building.ty)) squares.add(`${across + tx},${ty}`);
  }
  return squares;
}

export interface FarmGround {
  readonly beds: readonly Square[];
  readonly sprinklers: readonly Square[];
  readonly fences: readonly Square[];
  readonly paths: readonly Square[];
  readonly dogs: readonly Square[];
  readonly units: readonly HerdUnit[];
  readonly greenhouse: GreenhouseSite | null;
  /** Ids of the trees, brush and rocks already cleared. The rest still stand. */
  readonly cleared: ReadonlySet<string>;
}

/** Squares no building may stand on yet: unbought land, which only the Homestead has. */
export function offLimitsGround(area: BuildingArea, acres: ReadonlySet<string>): Set<string> {
  return area === "empire" ? new Set() : unownedAcreKeys(acres);
}

/** What is in the way of this kind. Yard pieces may stand on a path, so a bench can go on a patio. */
export function groundTakenFor(kind: EmpireBuildingKind, area: BuildingArea, ground: FarmGround): Set<string> {
  return takenGround(area, isYardDecor(kind) ? { ...ground, paths: [] } : ground);
}

export function takenGround(area: BuildingArea, ground: FarmGround): Set<string> {
  const plane = [
    ...[...ground.beds, ...ground.sprinklers].map((at) => {
      const { mx, my } = soilToMapTile(at.tx, at.ty);
      return { tx: mx, ty: my };
    }),
    ...ground.fences,
    ...ground.paths,
    ...ground.dogs,
    ...(ground.greenhouse ? greenhouseSquares(ground.greenhouse) : []),
    ...[...herdSquares(ground.units)].map((key) => {
      const [tx, ty] = key.split(",").map(Number);
      return { tx, ty };
    }),
  ];
  const taken = area === "empire" ? farFieldObstacleKeys(ground.cleared) : cropFieldObstacleKeys(ground.cleared);
  for (const { tx, ty } of plane) {
    if (area === "empire" ? tx >= FAR_FIELD_MAP_X : tx < FAR_FIELD_MAP_X) taken.add(`${area === "empire" ? tx - FAR_FIELD_MAP_X : tx},${ty}`);
  }
  return taken;
}
