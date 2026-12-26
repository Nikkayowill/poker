"use client";

import clsx from "clsx";
import { useEffect, useRef } from "react";
import { PATH_STONE_COST } from "@/lib/stackacres/cobblestone";
import { FENCE_WOOD_COST } from "@/lib/stackacres/fences";
import { SPRINKLER_DEFS, SPRINKLER_KINDS, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import type { BeltTool } from "@/lib/stackacres/toolbelt";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresMuiIcon } from "./stackacres-mui-icon";

/**
 * The bag: the tools that are not on the belt.
 *
 * The belt keeps the four things used all day (hand, hoe, can, seeds). The fence and the sprinklers
 * go here, and by the dock so do the rod and the bait. It opens beside the belt's last slot and one
 * tap on a row picks that tool and closes it, the same as the seed wheel next to it. Each row says
 * its name and what it costs in words, since a small picture alone was not enough to tell them apart.
 */

export interface StackAcresBagProps {
  held: BeltTool;
  sprinklerKind: SprinklerKind;
  /** He is standing by the dock, so the rod and the bait are in the bag. */
  nearWater: boolean;
  baitOn: boolean;
  /** Radishes held, which is what the bait is. */
  baitHeld: number;
  /** Build is available only on the Homestead and Far Field, but is not pinned to either map. */
  canBuild: boolean;
  onOpenBuild: () => void;
  onPickFence: () => void;
  onPickSprinkler: (kind: SprinklerKind) => void;
  onPickPath: () => void;
  onPickRod: () => void;
  onToggleBait: () => void;
  onClose: () => void;
}

function cost(wood: number, stone: number): string {
  return [wood > 0 ? `${wood} Wood` : "", stone > 0 ? `${stone} Stone` : ""].filter(Boolean).join(" and ");
}

export function StackAcresBag({
  held,
  sprinklerKind,
  nearWater,
  baitOn,
  baitHeld,
  canBuild,
  onOpenBuild,
  onPickFence,
  onPickSprinkler,
  onPickPath,
  onPickRod,
  onToggleBait,
  onClose,
}: StackAcresBagProps) {
  const firstRef = useRef<HTMLButtonElement | null>(null);

  // Opens with the first row focused, and Escape closes it like every other sheet here.
  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sa-bag" role="group" aria-label="Bag">
      <button type="button" className="sa-bag-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      {canBuild && (
        <button type="button" ref={firstRef} className="sa-bag-row sa-bag-action" title="Place a building or move one already on the farm." onClick={onOpenBuild}>
          <StackAcresMuiIcon name="build" />
          <span className="sa-bag-text">
            <strong>Build &amp; arrange</strong>
            <span>Place a building or move one already on the farm.</span>
          </span>
        </button>
      )}
      <button
        type="button"
        ref={canBuild ? undefined : firstRef}
        className={clsx("sa-bag-row", { "is-held": held === "fence" })}
        aria-pressed={held === "fence"}
        title={`${FENCE_WOOD_COST} Wood a piece`}
        onClick={onPickFence}
      >
        <StackAcresMuiIcon name="fence" />
        <span className="sa-bag-text">
          <strong>Fence</strong>
          <span>{FENCE_WOOD_COST} Wood a piece</span>
        </span>
      </button>
      {SPRINKLER_KINDS.map((kind) => {
        const def = SPRINKLER_DEFS[kind];
        const on = held === "sprinkler" && sprinklerKind === kind;
        return (
          <button
            key={kind}
            type="button"
            className={clsx("sa-bag-row", { "is-held": on })}
            aria-pressed={on}
            title={`${def.blurb} ${cost(def.wood, def.stone)}.`}
            onClick={() => onPickSprinkler(kind)}
          >
            <StackAcresMuiIcon name="sprinkler" />
            <span className="sa-bag-text">
              <strong>{def.label}</strong>
              <span>{def.blurb} {cost(def.wood, def.stone)}.</span>
            </span>
          </button>
        );
      })}
      <button
        type="button"
        className={clsx("sa-bag-row", { "is-held": held === "path" })}
        aria-pressed={held === "path"}
        title={`Lay a path. ${PATH_STONE_COST} Stone a piece, back when you pick it up.`}
        onClick={onPickPath}
      >
        <StackAcresMuiIcon name="cobble" />
        <span className="sa-bag-text">
          <strong>Cobblestone</strong>
          <span>Lay a path. {PATH_STONE_COST} Stone a piece, back when you pick it up.</span>
        </span>
      </button>
      {nearWater && (
        <>
          <button
            type="button"
            className={clsx("sa-bag-row", { "is-held": held === "rod" })}
            aria-pressed={held === "rod"}
            onClick={onPickRod}
          >
            <StackAcresMuiIcon name="rod" />
            <span className="sa-bag-text">
              <strong>Rod</strong>
              <span>Cast from the dock.</span>
            </span>
          </button>
          <button
            type="button"
            className={clsx("sa-bag-row", { "is-held": baitOn && baitHeld > 0, "is-spent": baitHeld === 0 })}
            role="switch"
            aria-checked={baitOn && baitHeld > 0}
            title={baitHeld > 0 ? `${baitHeld} left. Catches more trout and catfish.` : "Grow Radishes to use as bait."}
            disabled={baitHeld === 0}
            onClick={onToggleBait}
          >
            <StackAcresIcon name="ico-radish" size={24} />
            <span className="sa-bag-text">
              <strong>Radish bait: {baitOn && baitHeld > 0 ? "on" : "off"}</strong>
              <span>{baitHeld > 0 ? `${baitHeld} left. Catches more trout and catfish.` : "Grow Radishes to use as bait."}</span>
            </span>
          </button>
        </>
      )}
    </div>
  );
}
