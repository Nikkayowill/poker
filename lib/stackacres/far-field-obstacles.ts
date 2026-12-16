/**
 * The deterministic obstacle deal for the Far Field.
 *
 * The generator writes the wild-ground grid from the same masks that paint the map. This file adds the
 * map's fixed blockers and keeps the gate open, then uses the shared reachability-preserving dealer. Only
 * the obstacle's cleared state is stored per profile; these coordinates are deliberately derived so every
 * client and every server writer sees the same Far Field.
 */

import empireArea from "@/public/stackacres-td/areas/empire/area.json";
import { LAND_OBSTACLES } from "./land-clearing";
import { tileKey } from "@/lib/stackacres-td/movement";
import { dealLandObstacles, type LandObstaclePlacement } from "@/lib/stackacres-td/land-obstacles";
import { FAR_FIELD_MAP_HEIGHT, FAR_FIELD_MAP_WIDTH, FAR_FIELD_WILD_ROWS } from "./far-field-ground";

const TILE = 16;
const SEED = 0x4f52_4f49;
const START = { tx: Math.floor(empireArea.spawn.x / TILE), ty: Math.floor(empireArea.spawn.y / TILE) } as const;

function mapBlocked(): Set<string> {
  const blocked = new Set(empireArea.blocked.map(([tx, ty]) => tileKey(tx, ty)));
  for (const prop of empireArea.props) for (const [tx, ty] of prop.blocks) blocked.add(tileKey(tx, ty));
  return blocked;
}

const eligible = new Set<string>();
for (let ty = 0; ty < FAR_FIELD_MAP_HEIGHT; ty += 1) {
  for (let tx = 0; tx < FAR_FIELD_MAP_WIDTH; tx += 1) {
    if (FAR_FIELD_WILD_ROWS[ty]?.[tx] === "1") eligible.add(tileKey(tx, ty));
  }
}

const blocked = mapBlocked();
const keepClear = [
  { x: empireArea.exits[0].x, y: empireArea.exits[0].y, width: empireArea.exits[0].w, height: empireArea.exits[0].h },
  { x: empireArea.spawn.x - TILE / 2, y: empireArea.spawn.y - TILE / 2, width: TILE, height: TILE },
] as const;

export const FAR_FIELD_OBSTACLE_PLACEMENTS: readonly LandObstaclePlacement[] = dealLandObstacles(
  LAND_OBSTACLES.empire,
  {
    width: FAR_FIELD_MAP_WIDTH,
    height: FAR_FIELD_MAP_HEIGHT,
    tile: TILE,
    blocked,
    keepClear,
    from: START,
    eligible,
  },
  SEED,
);

export function farFieldObstaclePlacements(): readonly LandObstaclePlacement[] {
  return FAR_FIELD_OBSTACLE_PLACEMENTS;
}

export function farFieldObstacleOnMapTile(tx: number, ty: number): LandObstaclePlacement | null {
  return FAR_FIELD_OBSTACLE_PLACEMENTS.find((placement) => placement.tx === tx && placement.ty === ty) ?? null;
}

export function farFieldObstacleKeys(cleared: ReadonlySet<string>): Set<string> {
  return new Set(
    FAR_FIELD_OBSTACLE_PLACEMENTS
      .filter((placement) => !cleared.has(placement.id))
      .map((placement) => tileKey(placement.tx, placement.ty)),
  );
}
