"use client";

import { useCallback, useMemo, useState } from "react";
import { BuildBar } from "./build-bar";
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

interface GreenhousePlaceProps {
  active: boolean;
  greenhouse: GreenhouseSite | null;
  ground: GreenhouseGround;
  gold: number;
  unlimitedGold: boolean;
  inventory: StackAcresInventory;
  act: (action: Action) => Promise<ContractActionResult>;
  farmerTile: () => Tile | null;
  /** Walks him out into the yard from the Workshop, and says where he will stand. */
  stepOutside: () => Tile | null;
}

interface GreenhousePlace {
  buildMode: boolean;
  cancel: () => void;
  onBuildTap: (tile: Tile) => void;
  ghost: GreenhouseGhost | null;
  controls: React.ReactNode;
  begin: (() => void) | null;
}

export function useGreenhousePlace({ active, greenhouse, ground, gold, unlimitedGold, inventory, act, farmerTile, stepOutside }: GreenhousePlaceProps): GreenhousePlace {
  const [spot, setSpot] = useState<GreenhouseSite | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    // The plans are in the Workshop and the spot is outside. The outline waits until he is through the door.
    const farmer = active ? farmerTile() : stepOutside();
    if (!active && !farmer) return;
    const want = farmer
      ? { tx: farmer.tx - Math.floor(GREENHOUSE_TILES_WIDE / 2), ty: farmer.ty - GREENHOUSE_TILES_DEEP - 1 }
      : { tx: 36, ty: 18 };
    setSpot(nearestGreenhouseSite(want, ground, farmer ? [farmer] : []) ?? want);
  }, [active, farmerTile, ground, stepOutside]);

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

  const cancel = () => {
    setSpot(null);
    setNotice(null);
  };

  const controls = placing && (
    <BuildBar
      label="Placing the Greenhouse"
      problem={notice ?? problem}
      say={check.ok ? `Tap to move it. The tick builds the Greenhouse here for ${cost}.` : `The Greenhouse takes ${cost}, and you are short.`}
    >
      <button type="button" className="sa-cta" disabled={problem !== null || !check.ok} onClick={confirm} aria-label="Build it here">
        ✓
      </button>
      <button type="button" className="sa-sheet-close" onClick={cancel} aria-label="Cancel">
        ✕
      </button>
    </BuildBar>
  );

  return {
    buildMode: placing !== null,
    cancel,
    onBuildTap,
    ghost,
    controls,
    begin: greenhouse === null ? begin : null,
  };
}
