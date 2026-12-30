/**
 * Where an animal may be set down, and who gets a square when several are. The server decides with it and the browser
 * guesses with it (./optimistic-actions.ts), so an animal is never shown on a square it is about to be sent back from.
 */

import { cropFieldObstacleOnMapTile } from "./crop-field-obstacles";
import { FAR_FIELD_MAP_X } from "./far-field-ground";
import { farFieldObstacleOnMapTile } from "./far-field-obstacles";
import { greenhouseCovers, type GreenhouseSite } from "./greenhouse-site";
import { herdKey, herdPlacementProblem, type HerdPlacementProblem } from "./herd";
import { soilToMapTile } from "./hoeable";

interface Square {
  readonly tx: number;
  readonly ty: number;
}

export interface HerdGround {
  /** In soil squares, as they are stored. The rest are in map squares. */
  readonly beds: readonly Square[];
  readonly sprinklers: readonly Square[];
  readonly fences: readonly Square[];
  readonly greenhouse: GreenhouseSite | null;
  readonly built: ReadonlySet<string>;
  /** Ids of the trees, brush and rocks already cleared. */
  readonly cleared: ReadonlySet<string>;
}

export type HerdGroundProblem = HerdPlacementProblem | "overgrown" | "building" | "sprinkler" | "greenhouse";

function onMap(squares: readonly Square[]): Set<string> {
  return new Set(squares.map(({ tx, ty }) => {
    const { mx, my } = soilToMapTile(tx, ty);
    return herdKey(mx, my);
  }));
}

/** Asks of a map square, with `held` already standing, what is wrong with it. */
export function herdGroundCheck(ground: HerdGround, area: "homestead" | "empire") {
  const beds = onMap(ground.beds);
  const sprinklers = onMap(ground.sprinklers);
  const fences = new Set(ground.fences.map((piece) => herdKey(piece.tx, piece.ty)));
  return (tx: number, ty: number, held: ReadonlySet<string>): HerdGroundProblem | null => {
    const obstacle = area === "empire" ? farFieldObstacleOnMapTile(tx - FAR_FIELD_MAP_X, ty) : cropFieldObstacleOnMapTile(tx, ty);
    if (obstacle && !ground.cleared.has(obstacle.id)) return "overgrown";
    if (ground.built.has(herdKey(tx, ty))) return "building";
    const problem = herdPlacementProblem(tx, ty, { beds, fences, animals: held }, area);
    if (problem) return problem;
    if (sprinklers.has(herdKey(tx, ty))) return "sprinkler";
    return area === "homestead" && greenhouseCovers(ground.greenhouse, tx, ty) ? "greenhouse" : null;
  };
}

export interface HerdLanding extends Square {
  readonly unit: { readonly mapTx?: number | null; readonly mapTy?: number | null };
}

/**
 * Which of `moves` land. `standing` is everyone not being moved. Whoever cannot land, or is beaten to a square, keeps
 * the one they had, so nobody else may take it, which can turn down one more: it goes round until that stops.
 */
export function herdLandings<T extends HerdLanding>(
  moves: readonly T[],
  standing: ReadonlySet<string>,
  fits: (tx: number, ty: number, held: ReadonlySet<string>) => boolean,
): T[] {
  const held = new Set(standing);
  let waiting = [...moves];
  for (let turned = true; turned; ) {
    turned = false;
    const claimed = new Set<string>();
    waiting = waiting.filter(({ tx, ty, unit }) => {
      const key = herdKey(tx, ty);
      if (!claimed.has(key) && fits(tx, ty, held)) {
        claimed.add(key);
        return true;
      }
      if (unit.mapTx != null && unit.mapTy != null) held.add(herdKey(unit.mapTx, unit.mapTy));
      turned = true;
      return false;
    });
  }
  return waiting;
}
