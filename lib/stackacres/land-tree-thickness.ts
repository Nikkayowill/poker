import empireArea from "@/public/stackacres-td/areas/empire/area.json";
import homesteadArea from "@/public/stackacres-td/areas/homestead/area.json";
import type { LandObstacle } from "./land-clearing";
import { thicknessForHeight, type TreeThickness } from "./tree-nodes";

type SceneProp = { h: number; tag?: string; sway?: unknown };

function candidatesFor(ground: LandObstacle["ground"]): readonly SceneProp[] {
  const area = ground === "empire" ? empireArea : homesteadArea;
  return (area.props as SceneProp[]).filter((prop) => prop.tag === undefined && prop.sway !== undefined && prop.h >= 30);
}

const CANDIDATES = { empire: candidatesFor("empire"), other: candidatesFor("cropfields") } as const;

export function landTreeThickness(obstacle: Pick<LandObstacle, "id" | "kind" | "ground">): TreeThickness | undefined {
  if (obstacle.kind !== "tree") return undefined;
  const candidates = obstacle.ground === "empire" ? CANDIDATES.empire : CANDIDATES.other;
  if (candidates.length === 0) return undefined;
  let hash = 0;
  for (const character of obstacle.id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return thicknessForHeight(candidates[hash % candidates.length].h);
}
