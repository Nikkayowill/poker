/**
 * What a placed building covers, and what already stands where one is about to go.
 *
 * A building's own tiles are counted from its map's top left, so a Homestead coop and a Far Field barn can
 * both be at (39, 32). Everything else on the ground (beds, fences, paths, animals) is on one plane with
 * the Far Field `FAR_FIELD_MAP_X` across. These two functions are the only place one is turned into the
 * other. The browser and the server both use them, so they give the same answer.
 *
 * Pure. No Gold.
 */

import { buildingTiles, isPlaced, type BuildingArea, type EmpireBuilding } from "./empire-buildings";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { greenhouseSquares, type GreenhouseSite } from "./greenhouse-site";
import { herdSquares, type HerdUnit } from "./herd";
import { soilToMapTile } from "./hoeable";

interface Square {
  readonly tx: number;
  readonly ty: number;
}

export const BUILDING_IN_THE_WAY = "A building is in the way.";

/** Every square a placed building stands on, as "x,y" keys on the shared plane. */
export function builtSquares(buildings: readonly EmpireBuilding[]): Set<string> {
  const squares = new Set<string>();
  for (const building of buildings) {
    if (!isPlaced(building)) continue;
    const across = (building.area ?? "empire") === "empire" ? FAR_FIELD_MAP_X : 0;
    for (const { tx, ty } of buildingTiles(building.kind, building.tx, building.ty)) squares.add(`${across + tx},${ty}`);
  }
  return squares;
}

/** Everything on a farm's ground that a building may not be put down on. */
export interface FarmGround {
  /** Beds and sprinklers, by soil square. */
  readonly beds: readonly Square[];
  readonly sprinklers: readonly Square[];
  /** Fence pieces, paths and dogs, by map square. */
  readonly fences: readonly Square[];
  readonly paths: readonly Square[];
  readonly dogs: readonly Square[];
  readonly units: readonly HerdUnit[];
  readonly greenhouse: GreenhouseSite | null;
}

/** The squares of `area` that are taken, as "x,y" keys counted from that map's own top left. */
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
  const taken = new Set<string>();
  for (const { tx, ty } of plane) {
    if (area === "empire" ? tx >= FAR_FIELD_MAP_X : tx < FAR_FIELD_MAP_X) taken.add(`${area === "empire" ? tx - FAR_FIELD_MAP_X : tx},${ty}`);
  }
  return taken;
}
