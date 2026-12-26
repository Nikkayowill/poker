"use client";

import { useCallback, useMemo, useState } from "react";
import clsx from "clsx";
import type { Action } from "@/lib/stackacres/farm-actions";
import { GREENHOUSE_BUILD_GOLD, greenhouseBuildCheck } from "@/lib/stackacres/greenhouse";
import {
  GREENHOUSE_PROBLEM_MESSAGES,
  GREENHOUSE_TILES_DEEP,
  GREENHOUSE_TILES_WIDE,
  greenhousePlacementProblem,
  nearestGreenhouseSite,
  type GreenhouseGround,
  type GreenhouseSite,
} from "@/lib/stackacres/greenhouse-site";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import type { Tile } from "@/lib/stackacres/empire-buildings";
import { machineItemNoun } from "@/lib/stackacres/machine-items";
import type { ContractActionResult } from "./TownContractsModal";
import type { GreenhouseGhost } from "./world-contract";

/**
 * Putting the Greenhouse down on the Homestead (lib/stackacres/greenhouse-site.ts).
 *
 * The Workshop's card starts it. The glasshouse appears in front of the farmer, see-through over green or red
 * squares, each tap moves it, the tick builds it there and the cross gives up. Nothing is spent until the tick,
 * and a refusal puts it back and says why on the bar. Once built it stays where it was put.
 */

export interface GreenhousePlaceProps {
  /** The farmer is out on the Homestead. Everything here is off anywhere else. */
  active: boolean;
  /** Null while the farm has none to put down. */
  greenhouse: GreenhouseSite | null;
  /** What already stands on the yard, as map squares. */
  ground: GreenhouseGround;
  gold: number;
  unlimitedGold: boolean;
  inventory: StackAcresInventory;
  act: (action: Action) => Promise<ContractActionResult>;
  farmerTile: () => Tile | null;
}

export interface GreenhousePlace {
  /** The map takes taps as squares to place on instead of walking there. */
  buildMode: boolean;
  cancel: () => void;
  onBuildTap: (tile: Tile) => void;
  ghost: GreenhouseGhost | null;
  controls: React.ReactNode;
  /** Starts placing it, for the Workshop. Null where it cannot be started: off the Homestead or already built. */
  begin: (() => void) | null;
}

export function useGreenhousePlace({ active, greenhouse, ground, gold, unlimitedGold, inventory, act, farmerTile }: GreenhousePlaceProps): GreenhousePlace {
  const [spot, setSpot] = useState<GreenhouseSite | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Leaving the Homestead, or the Greenhouse going up, puts it away.
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (!active) setSpot(null);
  }
  const [wasBuilt, setWasBuilt] = useState(greenhouse !== null);
  if ((greenhouse !== null) !== wasBuilt) {
    setWasBuilt(greenhouse !== null);
    if (greenhouse !== null) setSpot(null);
  }

  const placing = active && greenhouse === null ? spot : null;

  const check = useMemo(
    () => greenhouseBuildCheck(inventory, unlimitedGold ? Number.POSITIVE_INFINITY : gold, false),
    [inventory, gold, unlimitedGold],
  );

  /** What is wrong with the spot, the farmer's square read now (he may have walked since the last tap). */
  const spotProblem = useCallback(
    (at: GreenhouseSite): string | null => {
      const farmer = farmerTile();
      const rule = greenhousePlacementProblem(at, ground, farmer ? [farmer] : []);
      return rule ? GREENHOUSE_PROBLEM_MESSAGES[rule] : null;
    },
    [ground, farmerTile],
  );
  const problem = useMemo(() => (placing ? spotProblem(placing) : null), [placing, spotProblem]);

  const placingTx = placing?.tx;
  const placingTy = placing?.ty;
  const ghost = useMemo<GreenhouseGhost | null>(
    () => (placingTx !== undefined && placingTy !== undefined ? { tx: placingTx, ty: placingTy, ok: problem === null } : null),
    [placingTx, placingTy, problem],
  );

  const begin = useCallback(() => {
    setNotice(null);
    const farmer = farmerTile();
    // The plan sitting just above the farmer, or the nearest spot that fits.
    const want = farmer
      ? { tx: farmer.tx - Math.floor(GREENHOUSE_TILES_WIDE / 2), ty: farmer.ty - GREENHOUSE_TILES_DEEP - 1 }
      : { tx: 36, ty: 18 };
    setSpot(nearestGreenhouseSite(want, ground, farmer ? [farmer] : []) ?? want);
  }, [farmerTile, ground]);

  const onBuildTap = useCallback(
    (tile: Tile) => {
      if (!placing) return;
      setNotice(null);
      setSpot({ tx: tile.tx - Math.floor(GREENHOUSE_TILES_WIDE / 2), ty: tile.ty - Math.floor(GREENHOUSE_TILES_DEEP / 2) });
    },
    [placing],
  );

  const confirm = () => {
    if (!placing) return;
    const now = spotProblem(placing);
    if (now) {
      setNotice(now);
      return;
    }
    setNotice(null);
    setSpot(null);
    void act({ action: "build-greenhouse", tx: placing.tx, ty: placing.ty }).then((result) => {
      if (!result.ok) {
        setSpot(placing);
        setNotice(result.message);
      }
    });
  };

  const cost = [
    `${GREENHOUSE_BUILD_GOLD.toLocaleString()} Gold`,
    ...check.lines.map((line) => `${line.needed.toLocaleString()} ${machineItemNoun(line.item, line.needed)}`),
  ].join(", ");

  let controls: React.ReactNode = null;
  if (placing) {
    controls = (
      <div className="sa-build-bar" role="toolbar" aria-label="Placing the Greenhouse">
        <p className={clsx("sa-build-say", (notice ?? problem) && "is-problem")}>
          {notice ?? problem ?? (check.ok ? `Tap to move it. The tick builds the Greenhouse here for ${cost}.` : `The Greenhouse takes ${cost}, and you are short.`)}
        </p>
        <div className="sa-build-keys">
          <button type="button" className="sa-cta" disabled={problem !== null || !check.ok} onClick={confirm} aria-label="Build it here">
            ✓
          </button>
          <button
            type="button"
            className="sa-sheet-close"
            onClick={() => {
              setSpot(null);
              setNotice(null);
            }}
            aria-label="Cancel"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  const cancel = () => {
    setSpot(null);
    setNotice(null);
  };

  return {
    buildMode: placing !== null,
    cancel,
    onBuildTap,
    ghost,
    controls,
    begin: active && greenhouse === null ? begin : null,
  };
}
