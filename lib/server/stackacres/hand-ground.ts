import "server-only";

import { handBeds } from "@/lib/stackacres-td/hand-route";
import { tileKey } from "@/lib/stackacres-td/movement";
import { cropFieldObstacleKeys } from "@/lib/stackacres/crop-field-obstacles";
import { buildingTiles, isPlaced, isWalkedOver, mapForArea } from "@/lib/stackacres/empire-buildings";
import { soilToMapTile } from "@/lib/stackacres/hoeable";
import type { SoilTile } from "@/lib/stackacres/soil";
import type { Sprinkler } from "@/lib/stackacres/sprinklers";
import { listEmpireBuildings } from "../stackacres-empire-building-store";
import { listStackAcresFences } from "../stackacres-fence-store";
import { listStackAcresLandObstacleStates } from "../stackacres-store";
import { clearedObstacleIds } from "./gathering";

/** Mirror the Homestead collision rules in TopdownScene.applyGates using the current save. */
export async function accessibleHandBeds(profileId: string, beds: SoilTile[], sprinklers: Sprinkler[]) {
  const [fences, buildings, land] = await Promise.all([
    listStackAcresFences(profileId), listEmpireBuildings(profileId), listStackAcresLandObstacleStates(profileId),
  ]);
  const blocked = cropFieldObstacleKeys(clearedObstacleIds(land));
  for (const bed of beds) {
    const { mx, my } = soilToMapTile(bed.tx, bed.ty);
    blocked.delete(tileKey(mx, my));
  }
  const map = mapForArea("homestead");
  for (const key of map.blocked) blocked.add(key);
  for (const { tx, ty } of fences) blocked.add(tileKey(tx, ty));
  for (const sprinkler of sprinklers) {
    const { mx, my } = soilToMapTile(sprinkler.tx, sprinkler.ty);
    blocked.add(tileKey(mx, my));
  }
  for (const building of buildings) {
    if (building.area !== "homestead" || !isPlaced(building) || isWalkedOver(building.kind)) continue;
    for (const { tx, ty } of buildingTiles(building.kind, building.tx, building.ty)) blocked.add(tileKey(tx, ty));
  }
  return handBeds({ ...map, blocked }, beds).spots;
}
