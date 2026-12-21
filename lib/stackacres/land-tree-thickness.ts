import empireArea from "@/public/stackacres-td/areas/empire/area.json";
import homesteadArea from "@/public/stackacres-td/areas/homestead/area.json";
import type { LandObstacle } from "./land-clearing";
import { thicknessForHeight, type TreeThickness } from "./tree-nodes";

type SceneProp = { h: number; tag?: string; sway?: unknown };

/** The trees the scene copies to stand on one ground (components/arcade/stackacres-td/scene.ts's `landTemplate`). */
function candidatesFor(ground: LandObstacle["ground"]): readonly SceneProp[] {
  const area = ground === "empire" ? empireArea : homesteadArea;
  return (area.props as SceneProp[]).filter((prop) => prop.tag === undefined && prop.sway !== undefined && prop.h >= 30);
}

const CANDIDATES = { empire: candidatesFor("empire"), other: candidatesFor("cropfields") } as const;

/**
 * How thick the tree drawn for a land-clearing obstacle is. The scene picks each one's art by a hash of its id out of
 * the area's own trees, so this makes the same pick off the same data and the Wood it pays matches the trunk on screen.
 * Anything that isn't a tree has no thickness.
 */
export function landTreeThickness(obstacle: Pick<LandObstacle, "id" | "kind" | "ground">): TreeThickness | undefined {
  if (obstacle.kind !== "tree") return undefined;
  const candidates = obstacle.ground === "empire" ? CANDIDATES.empire : CANDIDATES.other;
  if (candidates.length === 0) return undefined;
  let hash = 0;
  for (const character of obstacle.id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return thicknessForHeight(candidates[hash % candidates.length].h);
}
